import { NextResponse, type NextRequest } from 'next/server';
import { findProducts, nameKey } from '@/lib/product-cache';

/** ?name=이름 으로 승인한 제품을 찾는다. 이름이 없으면 찾을 제품이 있는지만 알려 준다. */
export async function GET(req: NextRequest) {
  const name = req.nextUrl.searchParams.get('name')?.slice(0, 100) ?? null;
  try {
    if (name === null) return NextResponse.json({ available: (await findProducts('', 1)).length > 0 });
    // 한 글자로는 너무 많은 제품이 나온다.
    if (nameKey(name).length < 2) return NextResponse.json({ error: '제품 이름을 두 글자 이상 적어 주세요.' }, { status: 400 });
    return NextResponse.json({ products: await findProducts(name) });
  } catch (err) {
    console.error('Product search failed:', err);
    return NextResponse.json({ error: '제품을 찾지 못했습니다. 잠시 뒤 다시 시도하거나 사진을 찍어 주세요.' }, { status: 503 });
  }
}
