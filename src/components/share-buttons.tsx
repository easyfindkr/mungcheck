'use client';

import { useEffect, useState } from 'react';
import type { Label } from '@/lib/label';
import type { Assessment } from '@/lib/rule-engine';
import { toPetProfile, type DogProfile } from '@/lib/saved-profile';
import { encodeShare } from '@/lib/share-link';
import { shareText } from '@/lib/share-text';
import { inputBox, primary, secondary } from './ui';

/** 휴대폰에서는 카카오톡이나 문자를 고르는 공유 창을 열고, 공유 창이 없는 브라우저에서는 복사만 보여 준다. */
export function ShareButtons({ label, assessment, profile }: { label: Label; assessment: Assessment; profile: DogProfile }) {
  // 공유 창은 버튼을 누른 직후에만 열 수 있어 글을 미리 만들어 둔다.
  const [text, setText] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const canShare = typeof navigator.share === 'function';

  useEffect(() => {
    let stale = false;
    encodeShare({ label, profile: toPetProfile(profile), status: assessment.status }).then((code) => {
      if (stale) return;
      setText(shareText(label, assessment, profile, `${window.location.origin}/share#${code}`));
      setState('idle');
    });
    return () => {
      stale = true;
    };
  }, [label, assessment, profile]);

  const copy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('failed');
    }
  };
  const share = async () => {
    if (!text) return;
    try {
      await navigator.share({ text });
    } catch (err) {
      // 보호자가 공유 창을 닫은 것은 오류가 아니다.
      if (!(err instanceof DOMException && err.name === 'AbortError')) await copy();
    }
  };

  return (
    <section aria-label="결과 공유" className="mt-5">
      <div className={`grid gap-2.5 ${canShare ? 'grid-cols-2' : ''}`}>
        {canShare && <button type="button" className={`${primary} !min-h-12 !px-2 !text-[15px]`} onClick={share} disabled={!text}>결과 공유하기</button>}
        <button type="button" className={secondary} onClick={copy} disabled={!text}>{state === 'copied' ? '복사했습니다' : '결과 복사하기'}</button>
      </div>
      <p role="status" className="mt-2.5 text-[14px] leading-relaxed text-faint">
        {state === 'copied'
          ? '카카오톡이나 문자에 붙여 넣어 보내세요.'
          : state === 'failed'
            ? '자동으로 복사하지 못했습니다. 아래 글을 길게 눌러 복사해 주세요.'
            : '받은 분이 링크를 누르면 이 결과가 열립니다. 글과 링크에는 등록한 질환과 알레르기가 들어갑니다.'}
      </p>
      {state === 'failed' && text && (
        <textarea readOnly rows={8} value={text} aria-label="공유할 글" onFocus={(e) => e.target.select()} className={`${inputBox} mt-2 px-3 py-2 text-[16px] leading-relaxed`} />
      )}
    </section>
  );
}
