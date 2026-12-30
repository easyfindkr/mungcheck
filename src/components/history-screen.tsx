'use client';

import { useState } from 'react';
import type { Status } from '@/lib/assessment-rules';
import type { AccountState } from '@/lib/account';
import { groupByProduct, type HistoryEntry } from '@/lib/scan-history';
import { AccountCard } from './account-card';
import { Chip, ErrorNote, focus, PageTitle, primary, verdictTone } from './ui';

const ORDER: Status[] = ['green', 'amber', 'red', 'gray'];
const formatDate = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });

type Props = {
  entries: HistoryEntry[];
  /** 지금 등록한 알레르기와 질환이 없는지 */
  unchecked: boolean;
  synced: boolean;
  account: AccountState;
  busy: boolean;
  error: string | null;
  onOpen: (entry: HistoryEntry) => void;
  /** 묶인 기록을 모두 지운다. */
  onRemove: (ids: string[]) => void;
  onScan: () => void;
};

export function HistoryScreen({ entries, unchecked, synced, account, busy, error, onOpen, onRemove, onScan }: Props) {
  const [filter, setFilter] = useState<Status | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const products = groupByProduct(entries);
  const count = (status: Status) => products.filter((p) => p.latest.status === status).length;
  // 고른 판정의 기록을 모두 지우면 전체를 보여 준다.
  const selected = filter && count(filter) > 0 ? filter : null;
  const shown = selected ? products.filter((p) => p.latest.status === selected) : products;

  return (
    <main className="pb-12">
      <PageTitle description="제품명과 원재료를 제대로 읽은 제품이 자동으로 저장됩니다. 같은 제품은 최근 결과만 보여 줍니다. 누르면 지금 등록한 반려견 정보로 다시 판정합니다.">
        내가 확인한
        <br />
        간식 목록
      </PageTitle>
      {error && <ErrorNote>{error}</ErrorNote>}

      {products.length === 0 ? (
        <div className="mt-10 border-t border-line pt-8">
          <p className="text-[16px] leading-relaxed text-body">아직 저장한 기록이 없습니다.</p>
          <button type="button" className={`${primary} mt-5`} onClick={onScan}>성분표 스캔 시작하기</button>
        </div>
      ) : (
        <>
          <div role="group" aria-label="판정으로 골라 보기" className="mt-8 flex flex-wrap gap-2">
            <Chip on={selected === null} onClick={() => setFilter(null)}>전체 {products.length}</Chip>
            {ORDER.filter((status) => count(status) > 0).map((status) => (
              <Chip key={status} on={selected === status} onClick={() => setFilter(status)}>{verdictTone(status, unchecked).label} {count(status)}</Chip>
            ))}
          </div>
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {shown.map(({ latest: entry, ids }) => {
              const tone = verdictTone(entry.status, unchecked);
              const name = entry.label.productName;
              return (
                <li key={entry.id} className="flex items-center gap-3">
                  <button type="button" disabled={busy} onClick={() => onOpen(entry)} className={`flex min-h-[76px] min-w-0 flex-1 items-center gap-3.5 py-4 text-left ${focus}`}>
                    <span aria-hidden="true" className={`size-3.5 shrink-0 rounded-full ${tone.fill}`} />
                    <span className="min-w-0">
                      <span className="block text-[17px] font-semibold leading-snug">{name}</span>
                      <span className="mt-0.5 block text-[14px] text-faint">
                        <span className={`font-semibold ${tone.text}`}>{tone.label}</span> · {formatDate(entry.scannedAt)}{ids.length > 1 && <> · <span className="whitespace-nowrap">{ids.length}번 확인</span></>}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={confirming === entry.id ? `${name} 기록 ${ids.length}개 정말 지우기` : `${name} 기록 지우기`}
                    onClick={() => (confirming === entry.id ? onRemove(ids) : setConfirming(entry.id))}
                    onBlur={() => setConfirming(null)}
                    className={`min-h-11 shrink-0 text-[14px] underline underline-offset-4 ${focus} ${confirming === entry.id ? 'font-semibold text-stop-text' : 'text-faint'}`}
                  >
                    {confirming === entry.id ? (ids.length > 1 ? `${ids.length}개 정말 지우기` : '정말 지우기') : '지우기'}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <AccountCard account={account} />
      <p className="mt-6 text-[14px] leading-relaxed text-faint">
        제품의 성분과 판정만 저장하고, 사진과 반려견의 질환 정보는 저장하지 않습니다.{' '}
        {account.signedIn ? '기록은 로그인한 계정에 저장되어 다른 기기에서도 볼 수 있습니다.' : synced ? '기록은 이 브라우저에서만 볼 수 있으며, 방문 기록을 지우면 다시 볼 수 없습니다.' : '지금은 이 브라우저에만 저장되며, 방문 기록을 지우면 함께 지워집니다.'}
      </p>
    </main>
  );
}
