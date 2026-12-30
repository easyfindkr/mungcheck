import type { RuleSet } from './assessment-rules.ts';
import { textKey } from './label-check.ts';
import type { Label } from './label.ts';
import type { PetProfile } from './profile.ts';
import { assess } from './rule-engine.ts';

// 대체 상품을 고르는 기준. 추천도 스캔한 제품과 똑같은 판독 엔진으로 판정한다.
//
// - 이 반려견에게 확인된 주의사항이 없는(녹색) 제품만 추천한다. 확인 필요도 추천하지 않는다.
// - 성분이 바뀐 적이 있는 제품과 지금 스캔한 제품은 뺀다.
// - 순서는 원재료가 비슷한 정도와 확인한 날짜로만 정한다. 수수료가 있는지는 보지 않는다.

export type Offer = { seller: string; url: string; affiliate: boolean };
export type Candidate = { id: string; label: Label; lastSeenAt: string; changed: boolean; offer: Offer | null };
export type Recommendations = {
  products: Candidate[];
  /** 추천 후보로 등록된 제품이 있는지. 없으면 추천 영역을 숨긴다. */
  available: boolean;
  /** 미리보기에서 화면을 보여 주기 위한 가상 제품 */
  example: boolean;
};

const MAX_RESULTS = 3;
/** 원재료는 많이 든 순서로 적으므로 앞쪽만 비교한다. */
const MAIN_INGREDIENTS = 5;

export function parseOffer({ seller, purchase_url: url, affiliate }: Record<string, unknown>): Offer | null {
  if (typeof seller !== 'string' || !seller.trim() || typeof url !== 'string' || !URL.canParse(url) || new URL(url).protocol !== 'https:') return null;
  return { seller: seller.trim(), url, affiliate: affiliate !== false };
}

/** 제휴 프로그램이 정한 문구. 쿠팡 문구는 반드시 그대로 써야 하므로 바꾸지 않는다. 추천 영역의 맨 앞에 보여 준다. 수수료를 받는 링크가 없으면 빈 목록이다. */
export function disclosures(offers: (Offer | null)[]): string[] {
  const texts = offers.flatMap((offer) => {
    if (!offer?.affiliate) return [];
    const host = new URL(offer.url).hostname;
    if (/(^|\.)(coupang\.com|coupa\.ng)$/.test(host)) return ['이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.'];
    if (/(^|\.)naver\.(com|me)$/.test(host)) return ['이 추천은 네이버 쇼핑 커넥트 활동의 일환으로, 판매 발생 시 수수료를 제공받습니다.'];
    return ['아래 링크로 구매하면 얌얌체크가 수수료를 받습니다.'];
  });
  return [...new Set(texts)];
}

export function recommend(scanned: Label, profile: PetProfile, rules: RuleSet, candidates: Candidate[]): Candidate[] {
  const main = (label: Label) => label.ingredients.slice(0, MAIN_INGREDIENTS).map(textKey);
  const wanted = new Set(main(scanned));
  const similarity = (label: Label) => main(label).filter((name) => wanted.has(name)).length;
  const name = textKey(scanned.productName ?? '');
  return candidates
    .filter(({ label, changed }) => !changed && textKey(label.productName ?? '') !== name && assess(label, profile, rules).status === 'green')
    .sort((a, b) => similarity(b.label) - similarity(a.label) || Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt))
    .slice(0, MAX_RESULTS);
}
