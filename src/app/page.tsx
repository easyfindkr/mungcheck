'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ProfileScreen } from '@/components/profile-screen';
import { ResultScreen, type LabelSource } from '@/components/result-screen';
import { ScanScreen } from '@/components/scan-screen';
import { Header, type Screen } from '@/components/ui';
import { FALLBACK_BREEDS, loadBreeds, type Breed } from '@/lib/breeds';
import { parseLabel, type Label } from '@/lib/label';
import type { Assessment } from '@/lib/rule-engine';
import { profileStore, toPetProfile, type DogProfile } from '@/lib/saved-profile';
import { compressImage, postForResult, RetryableError } from '@/lib/scan-client';

type Reading = { label: Label; source: LabelSource };

export default function MungCheckApp() {
  const profile = useSyncExternalStore(profileStore.subscribe, profileStore.get, profileStore.getServer);
  const [breeds, setBreeds] = useState<Breed[]>(FALLBACK_BREEDS);
  const [screen, setScreen] = useState<Screen>('profile');
  const [reading, setReading] = useState<Reading | null>(null);
  // 프로필을 바꾸면 이전 판정을 지우고, 같은 성분표로 다시 판정한다.
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 일시적 오류일 때만 남겨 두고, 사진을 다시 고르지 않아도 되게 한다.
  const [failedPhoto, setFailedPhoto] = useState<File | null>(null);
  const job = useRef<AbortController | null>(null);

  useEffect(() => {
    loadBreeds().then(setBreeds, () => {});
    return () => job.current?.abort();
  }, []);

  const show = (next: Screen) => {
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
  };

  /** 성공하면 true. 도중에 취소하거나 다른 화면으로 가면 결과를 버린다. */
  const run = async (work: (signal: AbortSignal) => Promise<Reading & { assessment: Assessment }>, photo?: File): Promise<boolean> => {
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
      setReading({ label: next.label, source: next.source });
      setAssessment(next.assessment);
      show('result');
      return true;
    } catch (err) {
      if (controller.signal.aborted) return false;
      setError(err instanceof Error ? err.message : '오류가 발생했습니다.');
      if (photo && err instanceof RetryableError) setFailedPhoto(photo);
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

  const analyzePhoto = (photo: File) =>
    run(async (signal) => {
      const body = new FormData();
      body.append('image', await compressImage(photo));
      body.append('profile', JSON.stringify(toPetProfile(profile)));
      const result = await postForResult<{ label: Label; assessment: Assessment }>('/api/analyze', { body, signal });
      return { ...result, source: 'photo' };
    }, photo);

  // AI를 호출하지 않고 이미 읽은 성분표를 판정한다.
  const assessLabel = (label: Label, source: LabelSource) =>
    run(async (signal) => ({
      label,
      source,
      assessment: await postForResult<Assessment>('/api/assess', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label, profile: toPetProfile(profile) }),
        signal,
      }),
    }));

  const go = (next: Screen) => {
    if (next === 'result' && !assessment) {
      if (reading) assessLabel(reading.label, reading.source);
      return;
    }
    reset();
    show(next);
  };

  const changeProfile = (next: DogProfile) => {
    // 판정 요청이 끝나기 전에 바꾸면 이전 프로필의 결과가 나오지 않게 멈춘다.
    reset();
    profileStore.set(next);
    setAssessment(null);
  };

  return (
    <div className="mx-auto min-h-screen max-w-[480px] px-5">
      <Header screen={screen} go={go} canResult={reading !== null} />
      {screen === 'profile' && (
        <ProfileScreen
          breeds={breeds}
          profile={profile}
          onChange={changeProfile}
          error={error}
          onScan={() => go('scan')}
          onReassess={reading ? () => go('result') : null}
          busy={busy}
        />
      )}
      {screen === 'scan' && (
        <ScanScreen
          preview={preview}
          busy={busy}
          error={error}
          onPhoto={analyzePhoto}
          onSample={(sample) => assessLabel(parseLabel(sample) ?? sample, 'sample')}
          onCancel={reset}
          onRetry={failedPhoto ? () => analyzePhoto(failedPhoto) : null}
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
          onEditProfile={() => go('profile')}
          onEditLabel={(label) => assessLabel(label, 'edited')}
          onScan={() => go('scan')}
        />
      )}
    </div>
  );
}
