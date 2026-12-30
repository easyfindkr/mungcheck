import { NextResponse, type NextRequest } from 'next/server';
import { parseLabel } from '@/lib/label';
import { loadCandidates } from '@/lib/product-cache';
import { parseProfile } from '@/lib/profile';
import { recommend, type Candidate, type Recommendations } from '@/lib/recommendation';
import { loadRules } from '@/lib/rule-store';
import { SAMPLES } from '@/lib/samples';

const examples = (): Candidate[] =>
  SAMPLES.map(({ label }, i) => ({ id: `example-${i}`, label: parseLabel(label) ?? label, lastSeenAt: new Date().toISOString(), changed: false, offer: null }));

/** 이 반려견에게 확인된 주의사항이 없는 대체 상품을 고른다. 보낸 정보는 저장하지 않는다. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const label = parseLabel(body?.label);
  const profile = parseProfile(body?.profile);
  if (!label || !profile) return NextResponse.json({ error: '성분표나 반려견 정보를 확인할 수 없습니다.' }, { status: 400 });
  try {
    const [registered, rules] = await Promise.all([loadCandidates(), loadRules()]);
    // 가상 제품은 미리보기에서만, 등록한 제품이 하나도 없을 때 예시로 보여 준다.
    const example = registered.length === 0 && process.env.VERCEL_ENV === 'preview';
    const candidates = example ? examples() : registered;
    const result: Recommendations = { products: recommend(label, profile, rules, candidates), available: candidates.length > 0, example };
    return NextResponse.json(result);
  } catch (err) {
    console.error('Recommendation failed:', err);
    return NextResponse.json({ error: '추천 제품을 불러오지 못했습니다.' }, { status: 503 });
  }
}
