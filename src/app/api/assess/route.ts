import { NextResponse, type NextRequest } from 'next/server';
import { parseLabel } from '@/lib/label';
import { parseProfile } from '@/lib/profile';
import { assess } from '@/lib/rule-engine';
import { loadRules } from '@/lib/rule-store';

// 이미 읽은 성분표를 반려견 정보에 맞춰 판정한다. AI를 호출하지 않는다.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const label = parseLabel(body?.label);
  const profile = parseProfile(body?.profile);
  if (!label || !profile) {
    return NextResponse.json({ error: '성분표나 반려견 정보를 확인할 수 없습니다.' }, { status: 400 });
  }
  return NextResponse.json(assess(label, profile, await loadRules()));
}
