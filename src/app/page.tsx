'use client';

import Link from 'next/link';
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react';
import { HistoryScreen } from '@/components/history-screen';
import { InstallHelp } from '@/components/install-help';
import { MergeScreen } from '@/components/merge-screen';
import { ProfileScreen } from '@/components/profile-screen';
import { ResultScreen, type LabelSource } from '@/components/result-screen';
import { ScanScreen } from '@/components/scan-screen';
import { focus, Header, type Screen } from '@/components/ui';
import { accountStore } from '@/lib/account';
import { FALLBACK_BREEDS, loadBreeds, type Breed } from '@/lib/breeds';
import { historyStore } from '@/lib/history-store';
import { parseLabel, type Label } from '@/lib/label';
import { compareLabels, missingParts } from '@/lib/label-merge';
import type { Assessment } from '@/lib/rule-engine';
import { isRecordable } from '@/lib/scan-history';
import { EMPTY_PROFILE, isUnchecked, profileStore, summarizeProfile, toPetProfile, type DogProfile } from '@/lib/saved-profile';
import { compressImage, LimitError, postForResult, RetryableError, SmallTextError } from '@/lib/scan-client';
import { applyTheme } from '@/lib/theme';

/** id는 기록에 남기는 스캔에만 있다. 샘플은 저장하지 않는다. */
type Reading = { label: Label; source: LabelSource; id: string | null };
type Result = Reading & { assessment: Assessment };

/** 홈 화면에 추가한 앱에서 뒤로 가기를 누르면 앱이 닫히지 않고 앞의 화면으로 가게 한다. */
function remember(screen: Screen) {
  if ((window.history.state?.screen ?? 'profile') !== screen) window.history.pushState({ screen }, '');
}

export default function MungCheckApp() {
  const saved = useSyncExternalStore(profileStore.subscribe, profileStore.get, profileStore.getServer);
  const { history, synced } = useSyncExternalStore(historyStore.subscribe, historyStore.get, historyStore.getServer);
  const account = useSyncExternalStore(accountStore.subscribe, accountStore.get, accountStore.getServer);
  const [breeds, setBreeds] = useState<Breed[]>(FALLBACK_BREEDS);
  const [screen, setScreen] = useState<Screen>('profile');
  // "프로필 없이 바로 스캔"을 누르면 저장한 정보는 그대로 두고 판정에만 쓰지 않는다.
  const [without, setWithout] = useState(false);
  const profile = without ? EMPTY_PROFILE : saved;
  const [openHealth, setOpenHealth] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  // 프로필을 바꾸면 이전 판정을 지우고, 같은 성분표로 다시 판정한다.
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 글자가 작거나 일시적 오류일 때만 남겨 두고, 사진을 다시 고르지 않아도 되게 한다.
  const [failedPhoto, setFailedPhoto] = useState<{ file: File; smallText: boolean } | null>(null);
  const [offerLogin, setOfferLogin] = useState(false);
  // 못 읽은 부분을 더 찍는 중이면 앞의 결과에 합친다. second는 합치기 전에 보호자에게 확인받을 새 사진의 결과다.
  const [adding, setAdding] = useState<{ second: Result | null } | null>(null);
  const job = useRef<AbortController | null>(null);

  useEffect(() => {
    loadBreeds().then(setBreeds, () => {});
    // 로그인 화면에서 돌아오면 로그인 버튼이 있던 기록 화면을 연다.
    accountStore.start().then((returned) => {
      if (!returned) return;
      remember('history');
      setScreen('history');
    }, () => {});
    return () => job.current?.abort();
  }, []);

  useEffect(() => applyTheme(saved.gender), [saved.gender]);

  const show = (next: Screen) => {
    remember(next);
    setScreen(next);
    window.scrollTo(0, 0);
  };

  /** 진행 중인 요청을 멈추고 오류를 지운다. */
  const reset = () => {
    job.current?.abort();
    job.current = null;
    setBusy(false);
    setPreview(null);
    setError(null);
    setFailedPhoto(null);
    setOfferLogin(false);
  };

  const accept = (next: Result) => {
    setReading({ label: next.label, source: next.source, id: next.id });
    setAssessment(next.assessment);
    setAdding(null);
    // 덜 읽힌 스캔은 다시 찍거나 직접 입력해 완성했을 때 남긴다.
    const scan = { label: next.label, status: next.assessment.status };
    if (next.id && isRecordable(scan)) historyStore.save({ id: next.id, ...scan });
    show('result');
  };

  /** 성공하면 true. 도중에 취소하거나 다른 화면으로 가면 결과를 버린다. */
  const run = async (work: (signal: AbortSignal) => Promise<Result>, photo?: File, done = accept): Promise<boolean> => {
    reset();
    const controller = new AbortController();
    job.current = controller;
    const url = photo ? URL.createObjectURL(photo) : null;
    setBusy(true);
    setPreview(url);
    if (photo) window.scrollTo(0, 0);
    try {
      const next = await work(controller.signal);
      if (controller.signal.aborted) return false;
      done(next);
      return true;
    } catch (err) {
      if (controller.signal.aborted) return false;
      setError(err instanceof Error ? err.message : '오류가 발생했습니다.');
      setOfferLogin(err instanceof LimitError && err.canLogin);
      if (photo && (err instanceof RetryableError || err instanceof SmallTextError)) setFailedPhoto({ file: photo, smallText: err instanceof SmallTextError });
      return false;
    } finally {
      if (url) URL.revokeObjectURL(url);
      if (job.current === controller) {
        job.current = null;
        setBusy(false);
        setPreview(null);
      }
    }
  };

  /** 앞의 결과와 합치기 전에 새 사진의 결과를 보여 준다. */
  const review = (second: Result) => {
    if (reading && !compareLabels(reading.label, second.label).useful) {
      throw new Error('이 사진에서 새로 읽은 내용이 없습니다. 못 읽은 부분을 더 가까이 찍어 주세요.');
    }
    setAdding({ second });
    window.scrollTo(0, 0);
  };

  const analyzePhoto = (photo: File, allowSmallText = false) =>
    run(async (signal) => {
      const body = new FormData();
      const { file, smallText } = await compressImage(photo);
      if (smallText && !allowSmallText) throw new SmallTextError();
      body.append('image', file);
      if (smallText) body.append('smallText', '1');
      body.append('profile', JSON.stringify(toPetProfile(profile)));
      const result = await postForResult<{ label: Label; assessment: Assessment }>('/api/analyze', { body, signal, headers: await accountStore.authorization() });
      return { ...result, source: 'photo', id: crypto.randomUUID() };
    }, photo, adding ? review : accept);

  // AI를 호출하지 않고 이미 읽은 성분표를 판정한다.
  const assessLabel = ({ label, source, id }: Reading, dog = profile) =>
    run(async (signal) => ({
      label,
      source,
      id,
      assessment: await postForResult<Assessment>('/api/assess', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label, profile: toPetProfile(dog) }),
        signal,
      }),
    }));

  const go = (next: Screen) => {
    setAdding(null);
    setOpenHealth(false);
    if (next === 'result' && !assessment) {
      if (reading) assessLabel(reading);
      return;
    }
    reset();
    // 다른 기기에서 저장하거나 지운 기록을 가져온다.
    if (next === 'history') void historyStore.sync();
    show(next);
  };

  const back = useEffectEvent((event: PopStateEvent) => {
    const previous: Screen = event.state?.screen ?? 'profile';
    if (previous === 'result' && !reading) {
      // 새로 고친 뒤라 보여 줄 결과가 없다. 기록을 바꿔 두어야 다음 뒤로 가기가 막히지 않는다.
      window.history.replaceState({ screen: 'scan' }, '');
      go('scan');
    } else go(previous);
  });
  useEffect(() => {
    const listener = (event: PopStateEvent) => back(event);
    window.addEventListener('popstate', listener);
    return () => window.removeEventListener('popstate', listener);
  }, []);

  const changeProfile = (next: DogProfile) => {
    // 판정 요청이 끝나기 전에 바꾸면 이전 프로필의 결과가 나오지 않게 멈춘다.
    reset();
    profileStore.set(next);
    setWithout(false);
    setAssessment(null);
  };

  const scan = (skip: boolean) => {
    // 쓰는 정보가 달라지면 앞의 판정은 맞지 않는다.
    if (skip !== without) setAssessment(null);
    setWithout(skip);
    go('scan');
  };

  const editHealth = () => {
    go('profile');
    setOpenHealth(true);
  };

  const dog = [profile.breed?.name ?? '견종 모름', profile.age === null ? '나이 모름' : `${profile.age}세`].join(' · ');
  const healthKnown = profile.noneKnown || summarizeProfile(profile) !== '';

  return (
    <div className="above-tabs mx-auto min-h-screen max-w-[480px] px-5">
      <Header screen={screen} go={go} canResult={reading !== null} />
      {screen === 'profile' && (
        <ProfileScreen
          breeds={breeds}
          profile={saved}
          onChange={changeProfile}
          onGender={(gender) => profileStore.set({ ...saved, gender })}
          startOpen={openHealth}
          error={error}
          onScan={() => scan(false)}
          onScanWithout={() => scan(true)}
          onReassess={reading ? () => {
            if (assessment && !without) return go('result');
            setWithout(false);
            setAssessment(null);
            void assessLabel(reading, saved);
          } : null}
          busy={busy}
        />
      )}
      {screen === 'scan' && adding?.second && reading && (
        <MergeScreen
          first={reading.label}
          second={adding.second.label}
          busy={busy}
          error={error}
          onMerge={(label) => assessLabel({ label, source: 'merged', id: reading.id ?? crypto.randomUUID() })}
          onUseSecond={() => adding.second && accept(adding.second)}
          onRetake={() => {
            reset();
            setAdding({ second: null });
            window.scrollTo(0, 0);
          }}
          onBack={() => go('result')}
        />
      )}
      {screen === 'scan' && !adding?.second && (
        <ScanScreen
          preview={preview}
          busy={busy}
          error={error}
          onPhoto={(photo) => analyzePhoto(photo)}
          onSample={(sample) => assessLabel({ label: parseLabel(sample) ?? sample, source: 'sample', id: null })}
          onProduct={(label) => assessLabel({ label, source: 'product', id: crypto.randomUUID() })}
          onCancel={reset}
          adding={adding && reading ? { missing: missingParts(reading.label), onBack: () => go('result') } : null}
          onRetry={failedPhoto ? () => analyzePhoto(failedPhoto.file, failedPhoto.smallText) : null}
          smallText={failedPhoto?.smallText ?? false}
          dog={{
            name: healthKnown || profile.breed || profile.age !== null ? dog : without ? '프로필 없이 확인' : '프로필 미설정',
            note: healthKnown ? '등록된 건강 정보 기준으로 확인' : '일반 성분 확인 · 건강 정보 추가 가능',
          }}
          onEditProfile={editHealth}
          onLogin={offerLogin ? () => go('history') : null}
        />
      )}
      {screen === 'result' && reading && assessment && (
        <ResultScreen
          profile={profile}
          label={reading.label}
          source={reading.source}
          assessment={assessment}
          busy={busy}
          error={error}
          onEditProfile={editHealth}
          onAddPhoto={() => {
            go('scan');
            setAdding({ second: null });
          }}
          onEditLabel={(label) => assessLabel({ label, source: 'edited', id: reading.id })}
          onScan={() => go('scan')}
        />
      )}
      {screen === 'history' && (
        <HistoryScreen
          unchecked={isUnchecked(profile)}
          entries={history.entries}
          synced={synced}
          account={account}
          busy={busy}
          error={error}
          onOpen={({ id, label }) => assessLabel({ id, label, source: 'history' })}
          onRemove={(ids) => ids.forEach(historyStore.remove)}
          onScan={() => go('scan')}
        />
      )}
      <footer className="pb-8 text-center">
        <InstallHelp />
        <p className="flex items-center justify-center gap-2 text-[13px] text-faint">
          <Link href="/privacy" className={`inline-flex min-h-11 items-center underline underline-offset-4 ${focus}`}>개인정보 처리방침</Link>
          <span aria-hidden="true">·</span>
          <span>service by 얌얌체크</span>
        </p>
      </footer>
    </div>
  );
}
