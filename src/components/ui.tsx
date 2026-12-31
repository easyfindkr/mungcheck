import Image from 'next/image';
import Link from 'next/link';
import logo from './logo.png';
import type { ReactNode } from 'react';
import type { Status } from '@/lib/assessment-rules';
import { STATUS_TEXT, UNCHECKED_TEXT } from '@/lib/messages';

export const focus =
  'outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-paper';
export const primary = `min-h-14 w-full rounded-lg bg-accent px-5 text-[17px] font-semibold text-on-accent shadow-[inset_0_-3px_0_var(--color-accent-edge)] transition-colors hover:bg-accent-hover disabled:opacity-60 ${focus}`;
export const secondary = `min-h-12 rounded-lg border border-line-strong bg-white px-4 text-[15px] font-semibold transition-colors hover:border-accent disabled:opacity-60 ${focus}`;
export const textButton = `min-h-11 shrink-0 text-[15px] font-semibold underline underline-offset-4 ${focus}`;
/** 눈에 띄어야 하는 안내 상자 */
export const notice = 'rounded-xl border border-accent-line bg-accent-soft';
export const card = 'rounded-xl border border-line bg-white';
export const inputBox = `w-full rounded-lg border border-input bg-white ${focus}`;

export const TONE: Record<Status, { label: string; summary: string; fill: string; text: string; soft: string }> = {
  green: {
    ...STATUS_TEXT.green,
    fill: 'bg-ok',
    text: 'text-ok-text',
    soft: 'bg-ok-soft',
  },
  amber: {
    ...STATUS_TEXT.amber,
    fill: 'bg-warn',
    text: 'text-warn-text',
    soft: 'bg-warn-soft',
  },
  red: {
    ...STATUS_TEXT.red,
    fill: 'bg-stop',
    text: 'text-stop-text',
    soft: 'bg-stop-soft',
  },
  gray: {
    ...STATUS_TEXT.gray,
    fill: 'bg-unknown',
    text: 'text-unknown-text',
    soft: 'bg-unknown-soft',
  },
};

/** 결과의 이름과 색. 알레르기와 질환을 모르면 녹색으로 보이지 않게 한다. */
export const verdictTone = (status: Status, unchecked: boolean) => (status === 'green' && unchecked ? { ...TONE.gray, ...UNCHECKED_TEXT } : TONE[status]);

/** 신호등. 확인 필요는 어느 불도 켤 수 없다는 뜻으로 세 칸을 모두 회색으로 둔다. */
export function Signal({ status, size }: { status: Status; size: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 flex-col items-center rounded-full bg-signal"
      style={{ padding: size * 0.14, gap: size * 0.12 }}
    >
      {(['red', 'amber', 'green'] as const).map((light) => {
        const color = status === light ? TONE[light].fill : 'bg-signal-off';
        return <span key={light} className={`rounded-full ${color}`} style={{ width: size, height: size }} />;
      })}
    </span>
  );
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-[15px] font-medium transition-colors ${focus} ${
        on ? 'border-accent-text bg-accent-text text-white' : 'border-input bg-white text-body hover:border-accent'
      }`}
    >
      {on && (
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M1.5 6.5 4.5 9.5 10.5 2.5" />
        </svg>
      )}
      {children}
    </button>
  );
}

export type Screen = 'profile' | 'scan' | 'result' | 'history';
/** 화면, 이름, 좁은 화면의 아래 메뉴에 쓰는 아이콘(24×24) */
const SCREENS: [Screen, string, string][] = [
  ['profile', '프로필', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 8c1-4 4-6 8-6s7 2 8 6'],
  ['scan', '스캔', 'M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 12h8'],
  ['result', '결과', 'M6 4h12v16H6zM9 9h6M9 13h6'],
  ['history', '기록', 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z'],
];

/** 서비스 로고와 이름. nameFromSm이면 좁은 화면에서 이름을 숨기고 화면 낭독기에만 읽어 준다. */
function BrandMark({ nameFromSm }: { nameFromSm?: boolean }) {
  return (
    <>
      {/* 작은 크기에서도 알아보게 얼굴만 크게 잘랐다. 앱 아이콘은 public/icons와 src/app에 있다. */}
      <Image src={logo} alt="" width={36} height={36} unoptimized className="shrink-0" />
      <span className={nameFromSm ? 'sr-only sm:not-sr-only' : undefined}>얌얌체크</span>
    </>
  );
}
const brand = `inline-flex min-h-11 min-w-11 items-center gap-2 rounded-lg text-[18px] font-bold text-accent-text ${focus}`;

/** 메뉴가 없는 화면(공유 결과, 개인정보 처리방침)의 머리글 */
export function Brand() {
  return (
    <Link href="/" className={brand}>
      <BrandMark />
      <span className="sr-only">첫 화면으로</span>
    </Link>
  );
}

/** 메뉴는 좁은 화면에서 화면 아래에 고정한다. 가려지지 않게 본문 아래에 above-tabs 여백을 둔다. */
export function Header({ screen, go, canResult }: { screen: Screen; go: (screen: Screen) => void; canResult: boolean }) {
  return (
    <header className="flex items-center justify-between pb-10 pt-6">
      <button type="button" onClick={() => go('profile')} className={brand}>
        <BrandMark nameFromSm />
        <span className="sr-only">첫 화면으로</span>
      </button>
      <nav aria-label="화면" className="flex gap-4 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:gap-0 max-sm:border-t max-sm:border-line max-sm:bg-white max-sm:pb-[env(safe-area-inset-bottom)]">
        {SCREENS.map(([id, name, icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => go(id)}
            disabled={id === 'result' && !canResult}
            aria-current={screen === id ? 'page' : undefined}
            className={`min-h-11 border-b-2 text-[15px] max-sm:flex max-sm:h-16 max-sm:flex-1 max-sm:flex-col max-sm:items-center max-sm:justify-center max-sm:gap-1 max-sm:border-0 max-sm:text-[12px] max-sm:focus-visible:ring-inset max-sm:focus-visible:ring-offset-0 ${focus} ${
              screen === id ? 'border-accent-text font-semibold text-accent-text' : 'border-transparent text-faint disabled:opacity-60'
            }`}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="sm:hidden">
              <path d={icon} />
            </svg>
            {name}
          </button>
        ))}
      </nav>
    </header>
  );
}

/** oneLine은 좁은 화면에서도 제목이 한 줄에 들어가게 글자를 줄인다. */
export function PageTitle({ children, description, oneLine }: { children: ReactNode; description: string; oneLine?: boolean }) {
  return (
    <>
      <h1 className={`${oneLine ? 'whitespace-nowrap text-[min(34px,8.7vw)]' : 'text-[34px]'} font-bold leading-[1.2] tracking-[-0.02em]`}>{children}</h1>
      <p className="mt-4 text-[16px] leading-relaxed text-muted">{description}</p>
    </>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="mt-6 rounded-lg bg-stop-soft px-4 py-3 text-[15px] leading-relaxed text-stop-text">
      {children}
    </div>
  );
}
