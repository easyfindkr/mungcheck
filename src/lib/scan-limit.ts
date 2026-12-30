import { createHmac } from 'node:crypto';
import { DAILY_SCANS } from './scan-limit-values.ts';

// 하루 사진 판독 횟수를 제한한다. 서버에서만 쓴다.
// 횟수를 확인할 수 없으면 막지 않는다. 데이터베이스 문제로 판독까지 멈추지 않게 하기 위해서다.

/**
 * 로그인하지 않은 사람은 쿠키를 지우면 횟수가 새로 시작되므로 같은 인터넷 주소의 합계도 센다.
 * 이동통신은 여러 사람이 한 주소를 함께 쓰므로 넉넉하게 둔다.
 */
const PER_ADDRESS = 40;
const TIMEOUT_MS = 3_000;

type Config = { url?: string; key?: string; secret?: string };
type Visitor = { authorization: string | null; guestId: string; address: string | null };
export type ScanTicket = { allowed: true; keys: string[] } | { allowed: false; reason: keyof typeof LIMIT_MESSAGE };

export const LIMIT_MESSAGE = {
  guest: `오늘 사진 판독 ${DAILY_SCANS.guest}번을 모두 썼어요. 로그인하면 오늘 ${DAILY_SCANS.member}번 더 읽을 수 있어요. 횟수는 밤 12시에 다시 채워집니다. 제품 이름으로 찾기는 계속 쓸 수 있어요.`,
  address: `지금 쓰는 인터넷에서 오늘 읽은 사진이 많아 잠시 막았어요. 로그인하면 오늘 ${DAILY_SCANS.member}번 읽을 수 있어요. 횟수는 밤 12시에 다시 채워집니다. 제품 이름으로 찾기는 계속 쓸 수 있어요.`,
  member: `오늘 사진 판독 ${DAILY_SCANS.member}번을 모두 썼어요. 횟수는 밤 12시에 다시 채워집니다. 제품 이름으로 찾기는 계속 쓸 수 있어요.`,
};

async function call(config: Config, name: string, body: object, request: typeof fetch): Promise<unknown> {
  const res = await request(`${config.url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: config.key!, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${name} responded ${res.status}`);
  return res.status === 204 ? null : res.json();
}

/** 로그인한 계정의 번호. 익명 사용자와 만료된 로그인은 로그인하지 않은 것으로 본다. */
async function findMember(config: Config, authorization: string | null, request: typeof fetch): Promise<string | null> {
  if (!authorization?.startsWith('Bearer ')) return null;
  const res = await request(`${config.url}/auth/v1/user`, { headers: { apikey: config.key!, Authorization: authorization }, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (res.status >= 500) throw new Error(`user responded ${res.status}`);
  const user = res.ok ? await res.json() : null;
  return typeof user?.id === 'string' && !user.is_anonymous ? user.id : null;
}

/** 판독하기 전에 한 번을 미리 센다. */
export async function takeScan(visitor: Visitor, config: Config, request: typeof fetch = fetch): Promise<ScanTicket> {
  const { url, key, secret } = config;
  if (!url || !key || !secret) return { allowed: true, keys: [] };
  // 번호와 주소를 그대로 저장하지 않는다.
  const hide = (value: string) => createHmac('sha256', secret).update(`scan-usage:${value}`).digest('hex');
  try {
    const member = await findMember(config, visitor.authorization, request);
    const counts: [key: string, max: number][] = member
      ? [[hide(`member:${member}`), DAILY_SCANS.member]]
      : [[hide(`guest:${visitor.guestId}`), DAILY_SCANS.guest], ...(visitor.address ? [[hide(`address:${visitor.address}`), PER_ADDRESS] as [string, number]] : [])];
    const keys = counts.map(([k]) => k);
    const blocked = await call(config, 'use_scan', { p_keys: keys, p_limits: counts.map(([, max]) => max) }, request);
    if (typeof blocked !== 'string') return { allowed: true, keys };
    return { allowed: false, reason: member ? 'member' : blocked === keys[1] ? 'address' : 'guest' };
  } catch (error) {
    console.error('Scan limit not checked:', error instanceof Error ? error.message : error);
    return { allowed: true, keys: [] };
  }
}

/** 읽지 못했으면 센 횟수를 돌려준다. */
export async function returnScan(keys: string[], config: Config, request: typeof fetch = fetch): Promise<void> {
  if (keys.length === 0) return;
  await call(config, 'return_scan', { p_keys: keys }, request).catch((error) => console.error('Scan count not returned:', error?.message));
}
