'use client';

import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Assessment } from '@/lib/rule-engine';
import { EMPTY_PROFILE } from '@/lib/saved-profile';
import { postForResult } from '@/lib/scan-client';
import { decodeShare, type SharedResult } from '@/lib/share-link';
import { ResultScreen } from './result-screen';
import { Brand, ErrorNote, PageTitle, primary, secondary } from './ui';

type State = { hash: string } & (
  | { kind: 'ready'; shared: SharedResult; assessment: Assessment }
  | { kind: 'broken' }
  | { kind: 'failed'; message: string }
);

const subscribeHash = (listener: () => void) => {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
};

/** 공유받은 결과. 받은 사람의 프로필이나 기록은 읽지도 바꾸지도 않는다. */
export function SharedResultPage() {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash.slice(1), () => null);
  const [state, setState] = useState<State | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (hash === null) return;
    const controller = new AbortController();
    const load = async (): Promise<State> => {
      const shared = await decodeShare(hash);
      if (!shared) return { hash, kind: 'broken' };
      const { label, profile } = shared;
      const assessment = await postForResult<Assessment>('/api/assess', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label, profile }),
        signal: controller.signal,
      });
      return { hash, kind: 'ready', shared, assessment };
    };
    load()
      .catch((err): State => ({ hash, kind: 'failed', message: err instanceof Error ? err.message : '결과를 열지 못했습니다.' }))
      .then((next) => {
        if (!controller.signal.aborted) setState(next);
      });
    return () => controller.abort();
  }, [hash, attempt]);

  const current = state?.hash === hash ? state : null;
  return (
    <div className="mx-auto min-h-screen max-w-[480px] px-5">
      <header className="flex min-h-11 items-center pb-10 pt-6"><Brand /></header>
      {!current && <p role="status" className="text-[16px] text-muted">공유받은 결과를 여는 중입니다.</p>}
      {current?.kind === 'broken' && (
        <main className="pb-12">
          <PageTitle description="주소가 중간에 잘렸을 수 있습니다. 보낸 분에게 다시 공유해 달라고 해 주세요.">결과를 열 수 없습니다</PageTitle>
          <Link href="/" className={`${primary} mt-10 flex items-center justify-center`}>내 반려견 간식 확인하기</Link>
        </main>
      )}
      {current?.kind === 'failed' && (
        <main className="pb-12">
          <PageTitle description="인터넷 연결을 확인하고 다시 시도해 주세요.">결과를 열지 못했습니다</PageTitle>
          <ErrorNote>{current.message}</ErrorNote>
          <button type="button" className={`${secondary} mt-5 w-full`} onClick={() => setAttempt(attempt + 1)}>다시 시도</button>
        </main>
      )}
      {current?.kind === 'ready' && (
        <ResultScreen
          profile={{ ...EMPTY_PROFILE, ...current.shared.profile, avoidText: current.shared.profile.avoidIngredients.join(', '), otherConditionText: current.shared.profile.otherConditions.join(', ') }}
          label={current.shared.label}
          source="shared"
          assessment={current.assessment}
          sharedStatus={current.shared.status}
        />
      )}
    </div>
  );
}
