import type { ReactNode } from 'react';
import type { Status } from '@/lib/assessment-rules';

export const focus =
  'outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-paper';
export const primary = `min-h-14 w-full rounded-lg bg-ink px-5 text-[17px] font-semibold text-white transition-colors hover:bg-[#3a3835] disabled:opacity-60 ${focus}`;
export const secondary = `min-h-12 rounded-lg border border-line-strong bg-white px-4 text-[15px] font-semibold transition-colors hover:border-ink disabled:opacity-60 ${focus}`;
export const textButton = `min-h-11 shrink-0 text-[15px] font-semibold underline underline-offset-4 ${focus}`;
export const card = 'rounded-xl border border-line bg-white';
export const inputBox = `w-full rounded-lg border border-[#dad4cb] bg-white ${focus}`;

export const TONE: Record<Status, { label: string; summary: string; fill: string; text: string; soft: string }> = {
  green: {
    label: '확인된 주의사항 없음',
    summary: '확인 가능한 성분과 등록된 관리 기준에서 주의사항이 발견되지 않았습니다.',
    fill: 'bg-ok',
    text: 'text-ok-text',
    soft: 'bg-ok-soft',
  },
  amber: {
    label: '주의',
    summary: '건강 관리 목적이나 의심되는 알레르기, 피하고 싶은 원료에 해당합니다.',
    fill: 'bg-warn',
    text: 'text-warn-text',
    soft: 'bg-warn-soft',
  },
  red: {
    label: '급여 주의',
    summary: '유해 원료나 확인된 알레르기 원료가 발견되었습니다.',
    fill: 'bg-stop',
    text: 'text-stop-text',
    soft: 'bg-stop-soft',
  },
  gray: {
    label: '확인 필요',
    summary: '표기되지 않았거나 확인이 더 필요한 정보가 있어 판단할 수 없습니다.',
    fill: 'bg-unknown',
    text: 'text-unknown-text',
    soft: 'bg-unknown-soft',
  },
};

/** 신호등. 확인 필요는 어느 불도 켤 수 없다는 뜻으로 세 칸을 모두 회색으로 둔다. */
export function Signal({ status, size }: { status: Status | 'all'; size: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 flex-col items-center rounded-full bg-ink"
      style={{ padding: size * 0.14, gap: size * 0.12 }}
    >
      {(['red', 'amber', 'green'] as const).map((light) => {
        const color = status === 'gray' ? TONE.gray.fill : status === 'all' || status === light ? TONE[light].fill : 'bg-[#35332f]';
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

export type Screen = 'profile' | 'scan' | 'result';
const SCREENS: [Screen, string][] = [
  ['profile', '프로필'],
  ['scan', '스캔'],
  ['result', '결과'],
];

export function Header({ screen, go, canResult }: { screen: Screen; go: (screen: Screen) => void; canResult: boolean }) {
  return (
    <header className="flex items-center justify-between pb-10 pt-6">
      <span className="flex items-center gap-2.5 text-[18px] font-bold">
        <Signal status="all" size={6} />
        멍체크
      </span>
      <nav aria-label="진행 단계" className="flex gap-4">
        {SCREENS.map(([id, name]) => (
          <button
            key={id}
            type="button"
            onClick={() => go(id)}
            disabled={id === 'result' && !canResult}
            aria-current={screen === id ? 'step' : undefined}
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

export function PageTitle({ children, description }: { children: ReactNode; description: string }) {
  return (
    <>
      <h1 className="text-[34px] font-bold leading-[1.2] tracking-[-0.02em]">{children}</h1>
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
