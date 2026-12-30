'use client';

import { useState } from 'react';
import { inputBox, primary, secondary } from './ui';

/** 휴대폰에서는 카카오톡이나 문자를 고르는 공유 창을 열고, 공유 창이 없는 브라우저에서는 복사만 보여 준다. */
export function ShareButtons({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const canShare = typeof navigator.share === 'function';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('failed');
    }
  };
  const share = async () => {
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
        {canShare && <button type="button" className={`${primary} !min-h-12 !px-2 !text-[15px]`} onClick={share}>결과 공유하기</button>}
        <button type="button" className={secondary} onClick={copy}>{state === 'copied' ? '복사했습니다' : '결과 복사하기'}</button>
      </div>
      <p role="status" className="mt-2.5 text-[14px] leading-relaxed text-faint">
        {state === 'copied'
          ? '카카오톡이나 문자에 붙여 넣어 보내세요.'
          : state === 'failed'
            ? '자동으로 복사하지 못했습니다. 아래 글을 길게 눌러 복사해 주세요.'
            : '공유하는 글에는 등록한 질환과 알레르기가 함께 들어갑니다.'}
      </p>
      {state === 'failed' && (
        <textarea readOnly rows={8} value={text} aria-label="공유할 글" onFocus={(e) => e.target.select()} className={`${inputBox} mt-2 px-3 py-2 text-[16px] leading-relaxed`} />
      )}
    </section>
  );
}
