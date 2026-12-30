import Image from 'next/image';
import Link from 'next/link';
import logo from './logo.png';
import type { ReactNode } from 'react';
import type { Status } from '@/lib/assessment-rules';
import { STATUS_TEXT, UNCHECKED_TEXT } from '@/lib/messages';

export const focus =
  'outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-paper';
export const primary = `min-h-14 w-full rounded-lg bg-ink px-5 text-[17px] font-semibold text-white transition-colors hover:bg-[#3a3835] disabled:opacity-60 ${focus}`;
export const secondary = `min-h-12 rounded-lg border border-line-strong bg-white px-4 text-[15px] font-semibold transition-colors hover:border-ink disabled:opacity-60 ${focus}`;
export const textButton = `min-h-11 shrink-0 text-[15px] font-semibold underline underline-offset-4 ${focus}`;
export const card = 'rounded-xl border border-line bg-white';
export const inputBox = `w-full rounded-lg border border-[#dad4cb] bg-white ${focus}`;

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

/** 신호등. 확인 필요는 어느 불도 켤 수 없다는 뜻으로 세 칸을 모두 회색으로 둔다. */
/** 결과의 이름과 색. 알레르기와 질환을 모르면 녹색으로 보이지 않게 한다. */
export const verdictTone = (status: Status, unchecked: boolean) => (status === 'green' && unchecked ? { ...TONE.gray, ...UNCHECKED_TEXT } : TONE[status]);

export function Signal({ status, size }: { status: Status; size: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 flex-col items-center rounded-full bg-ink"
      style={{ padding: size * 0.14, gap: size * 0.12 }}
    >
      {(['red', 'amber', 'green'] as const).map((light) => {
        const color = status === 'gray' ? TONE.gray.fill : status === light ? TONE[light].fill : 'bg-[#35332f]';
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
        on ? 'border-ink bg-ink text-white' : 'border-[#dad4cb] bg-white text-body hover:border-ink'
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
const SCREENS: [Screen, string][] = [
  ['profile', '프로필'],
  ['scan', '스캔'],
  ['result', '결과'],
  ['history', '기록'],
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
const brand = `inline-flex min-h-11 min-w-11 items-center gap-2 rounded-lg text-[18px] font-bold ${focus}`;

/** 메뉴가 없는 화면(공유 결과, 개인정보 처리방침)의 머리글 */
export function Brand() {
  return (
    <Link href="/" className={brand}>
      <BrandMark />
      <span className="sr-only">첫 화면으로</span>
    </Link>
  );
}

export function Header({ screen, go, canResult }: { screen: Screen; go: (screen: Screen) => void; canResult: boolean }) {
  return (
    <header className="flex items-center justify-between pb-10 pt-6">
      <button type="button" onClick={() => go('profile')} className={brand}>
        <BrandMark nameFromSm />
        <span className="sr-only">첫 화면으로</span>
      </button>
      <nav aria-label="화면" className="flex gap-5 sm:gap-4">
        {SCREENS.map(([id, name]) => (
          <button
            key={id}
            type="button"
            onClick={() => go(id)}
            disabled={id === 'result' && !canResult}
            aria-current={screen === id ? 'page' : undefined}
            className={`min-h-11 border-b-2 text-[15px] ${focus} ${
              screen === id ? 'border-ink font-semibold' : 'border-transparent text-faint disabled:text-[#a8a299]'
            }`}
          >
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
