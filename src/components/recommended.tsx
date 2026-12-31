'use client';

import { useEffect, useState } from 'react';
import type { Label } from '@/lib/label';
import { disclosures, type Recommendations } from '@/lib/recommendation';
import { comparedIngredients, toPetProfile, type DogProfile } from '@/lib/saved-profile';
import { postForResult } from '@/lib/scan-client';
import { card, focus } from './ui';

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });

/** 추천할 제품이 등록되어 있지 않거나 불러오지 못하면 아무것도 보여 주지 않는다. */
export function Recommended({ label, profile, unchecked }: { label: Label; profile: DogProfile; unchecked: boolean }) {
  const request = JSON.stringify({ label, profile: toPetProfile(profile) });
  const [loaded, setLoaded] = useState<{ request: string; result: Recommendations } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    postForResult<Recommendations>('/api/recommend', { headers: { 'Content-Type': 'application/json' }, body: request, signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setLoaded({ request, result });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [request]);

  // 성분표나 프로필이 바뀌면 이전 추천을 보여 주지 않는다.
  const result = loaded?.request === request ? loaded.result : null;
  if (!result?.available) return null;
  const { products, example } = result;
  const notices = disclosures(products.map((p) => p.offer));

  return (
    <section aria-labelledby="recommended" className="mt-10">
      <div className="flex items-center gap-2">
        <h2 id="recommended" className="text-[20px] font-bold">대신 살펴볼 제품</h2>
        {notices.length > 0 && <span className="rounded bg-line px-1.5 py-0.5 text-[12px] font-medium leading-normal text-muted">광고</span>}
      </div>
      {example && (
        <p className="mt-3 rounded-lg bg-unknown-soft px-4 py-3 text-[15px] leading-relaxed text-unknown-text">
          화면을 확인하기 위한 예시입니다. 실제로 파는 제품이 아니며 공개 사이트에는 나오지 않습니다.
        </p>
      )}
      {products.length === 0 ? (
        <p className="mt-2 text-[15px] leading-relaxed text-body">확인을 마친 제품 가운데 지금 등록한 반려견 정보에 맞는 것이 아직 없습니다.</p>
      ) : (
        <>
          <p className="mt-2 text-[15px] leading-relaxed text-body">
            확인된 제품 데이터로 성분을 비교한 후보예요. 현재 포장의 성분이 같은지 확인해 주세요.{unchecked && ' 우리 아이의 알레르기와 질환에 맞는지는 확인하지 않았습니다.'}
          </p>
          <ul className="mt-4 space-y-3">
            {products.map(({ id, label: { productName, ingredients }, lastSeenAt, offer }) => (
              <li key={id} className={`p-5 ${card}`}>
                <p className="text-[17px] font-semibold leading-snug">{example && '[예시] '}{productName}</p>
                <p className="mt-1.5 text-[15px] leading-relaxed text-body">원재료: {ingredients.join(', ')}</p>
                <p className="mt-1 text-[14px] text-faint">비교 기준: 원재료 표기상 {comparedIngredients(profile)} 여부</p>
                {!example && <p className="mt-1 text-[14px] text-faint">{formatDate(lastSeenAt)}에 확인한 포장</p>}
                {offer && (
                  <a
                    href={offer.url}
                    target="_blank"
                    rel="sponsored nofollow noopener noreferrer"
                    className={`mt-4 flex min-h-12 items-center justify-center rounded-lg border border-line-strong px-4 text-[15px] font-semibold transition-colors hover:border-accent ${focus}`}
                  >
                    {offer.seller}에서 보기
                  </a>
                )}
              </li>
            ))}
          </ul>
          {/* 광고 문구를 상품 아래에 두는 것은 Hank 결정(2026-12-30) */}
          {notices.length > 0 && <p className="mt-3 text-[13px] leading-relaxed text-muted">[광고] {notices.join(' ')}</p>}
        </>
      )}
    </section>
  );
}
