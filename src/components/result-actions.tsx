'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { Label } from '@/lib/label';
import type { Assessment } from '@/lib/rule-engine';
import { toPetProfile, type DogProfile } from '@/lib/saved-profile';
import { encodeShare } from '@/lib/share-link';
import { shareText } from '@/lib/share-text';
import { focus, inputBox } from './ui';

const ICONS = {
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></>,
  copy: <><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></>,
  done: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13 7 4 4" /></>,
  star: <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />,
  trash: <><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7" /><path d="M10.2 10.8v5.2M13.8 10.8v5.2" /></>,
};

/** pressed를 주면 켜고 끄는 버튼이 되고, 켜졌을 때 아이콘 안을 채운다. */
export function IconButton({ icon, name, tooltip, onClick, disabled, pressed }: { icon: keyof typeof ICONS; name: string; tooltip: string; onClick: () => void; disabled?: boolean; pressed?: boolean }) {
  return (
    <button type="button" aria-label={name} title={tooltip} aria-pressed={pressed} onClick={onClick} disabled={disabled} className={`grid size-11 place-items-center rounded-lg text-accent-text transition-colors hover:bg-line disabled:opacity-60 ${focus}`}>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill={pressed ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONS[icon]}</svg>
    </button>
  );
}

const PRIVACY = '글과 링크에는 등록한 질환과 알레르기가 들어갑니다.';
const MESSAGE = {
  shared: PRIVACY,
  copied: `복사했습니다. 카카오톡이나 문자에 붙여 넣어 보내세요. ${PRIVACY}`,
  failed: `자동으로 복사하지 못했습니다. 아래 글을 길게 눌러 복사해 주세요. ${PRIVACY}`,
};

type Props = {
  children: ReactNode;
  label: Label;
  assessment: Assessment;
  profile: DogProfile;
  edit?: { name: string; onClick: () => void };
};

/** 제목 줄 오른쪽의 공유, 복사, 수정 아이콘. 공유 창이 없는 브라우저에서는 공유를 빼고 보여 준다. */
export function ResultActions({ children, label, assessment, profile, edit }: Props) {
  // 공유 창은 버튼을 누른 직후에만 열 수 있어 글을 미리 만들어 둔다.
  const [text, setText] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | keyof typeof MESSAGE>('idle');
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
    setState('shared');
    try {
      await navigator.share({ text });
    } catch (err) {
      // 보호자가 공유 창을 닫은 것은 오류가 아니다.
      if (!(err instanceof DOMException && err.name === 'AbortError')) await copy();
    }
  };

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">{children}</div>
        <div className="-mr-2.5 -mt-2 flex shrink-0">
          {canShare && <IconButton icon="share" name="결과 공유하기" tooltip="공유" onClick={share} disabled={!text} />}
          <IconButton icon={state === 'copied' ? 'done' : 'copy'} name="결과 복사하기" tooltip="복사" onClick={copy} disabled={!text} />
          {edit && <IconButton icon="edit" name={edit.name} tooltip="수정" onClick={edit.onClick} />}
        </div>
      </div>
      <p role="status" className={state === 'idle' ? 'sr-only' : 'mt-2 text-[14px] leading-relaxed text-muted'}>{state !== 'idle' && MESSAGE[state]}</p>
      {state === 'failed' && text && (
        <textarea readOnly rows={8} value={text} aria-label="공유할 글" onFocus={(e) => e.target.select()} className={`${inputBox} mt-2 px-3 py-2 text-[16px] leading-relaxed`} />
      )}
    </>
  );
}
