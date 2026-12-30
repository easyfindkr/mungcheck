import { createHash } from 'node:crypto';
import { parseLabel, type Label } from './label.ts';
import { parseOffer, type Candidate } from './recommendation.ts';

// 사진에서 읽은 제품 성분을 모아 다시 쓴다. 서버에서만 쓴다.
//
// - 새로 찍은 사진은 언제나 AI가 읽는다. 이름이 같다고 저장된 성분으로 바꾸지 않는다.
// - 읽은 값은 검토 대기로만 들어가고, 대시보드에서 승인한 제품만 찾을 수 있다.
// - 1년 넘게 다시 확인되지 않은 제품은 성분이 바뀌었을 수 있어 보여 주지 않는다.

export type Product = {
  id: string;
  label: Label;
  /** 이 성분을 사진으로 마지막에 확인한 날 */
  lastSeenAt: string;
  /** 그 뒤에 같은 이름이 다른 성분으로 읽힌 적이 있다. 리뉴얼일 수 있다. */
  changed: boolean;
};

const TIMEOUT_MS = 4_000;
const MAX_AGE_MS = 365 * 24 * 60 * 60_000;
const MAX_RESULTS = 10;

/** 띄어쓰기와 기호를 뺀 이름. 데이터베이스의 product_key()와 같아야 한다. */
export const nameKey = (name: string) => name.normalize('NFKC').replace(/[\s!-/:-@[-`{-~·]/g, '').toLowerCase();

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Supabase is not configured');
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, 'Content-Type': 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Product data responded ${res.status}`);
  return res;
}

/** 제품명과 성분표를 끝까지 읽은 것만 모은다. */
export const isCollectable = (label: Label) =>
  label.productName !== null && nameKey(label.productName) !== '' && label.ingredientsVisibility === 'complete' && label.analysisVisibility === 'complete';

/** 읽은 성분표를 검토 대기로 보낸다. 실패해도 판정에는 영향이 없다. */
export async function submitProduct(label: Label, photo: Buffer): Promise<void> {
  if (!isCollectable(label)) return;
  try {
    const body = JSON.stringify({ p_label: label, p_photo_hash: createHash('sha256').update(photo).digest('hex') });
    await request('rpc/submit_product_label', { method: 'POST', body });
  } catch (err) {
    console.error('Product label not collected:', err);
  }
}

export function parseProduct(raw: unknown): Product | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, label, last_seen_at: lastSeenAt, changed_at: changedAt } = raw as Record<string, unknown>;
  const parsed = parseLabel(label);
  if (typeof id !== 'string' || typeof lastSeenAt !== 'string' || !parsed || !isCollectable(parsed)) return null;
  return { id, label: parsed, lastSeenAt, changed: typeof changedAt === 'string' && Date.parse(changedAt) > Date.parse(lastSeenAt) };
}

/** 승인한 제품을 이름으로 찾는다. 빈 이름이면 가장 최근에 확인한 제품을 돌려준다. */
export async function findProducts(name: string, limit = MAX_RESULTS): Promise<Product[]> {
  const params = new URLSearchParams({
    select: 'id,label,last_seen_at,changed_at',
    approved: 'is.true',
    name_key: `like.*${nameKey(name)}*`,
    last_seen_at: `gte.${new Date(Date.now() - MAX_AGE_MS).toISOString()}`,
    order: 'last_seen_at.desc',
    limit: String(limit),
  });
  const rows = await (await request(`product_labels?${params}`)).json();
  return Array.isArray(rows) ? rows.flatMap((row) => parseProduct(row) ?? []) : [];
}

const MAX_CANDIDATES = 200;

export function parseCandidate(raw: unknown): Candidate | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const row = raw as Record<string, unknown>;
  const product = parseProduct(row.product);
  return product && { ...product, offer: parseOffer(row) };
}

/** 추천하기로 등록했고 성분도 승인한 제품. 승인하지 않은 제품은 데이터베이스가 걸러 낸다. */
export async function loadCandidates(): Promise<Candidate[]> {
  const params = new URLSearchParams({
    select: 'seller,purchase_url,affiliate,product:product_labels!inner(id,label,last_seen_at,changed_at)',
    active: 'is.true',
    'product.approved': 'is.true',
    'product.last_seen_at': `gte.${new Date(Date.now() - MAX_AGE_MS).toISOString()}`,
    limit: String(MAX_CANDIDATES),
  });
  const rows = await (await request(`product_recommendations?${params}`)).json();
  return Array.isArray(rows) ? rows.flatMap((row) => parseCandidate(row) ?? []) : [];
}
