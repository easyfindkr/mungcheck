import { PROVIDER_ID } from './login.ts';

// 계정을 삭제하기 전에 카카오와의 연결을 끊는다. 카카오는 탈퇴할 때 연결 해제를 반드시 요청하라고 정한다.
// https://developers.kakao.com/docs/ko/kakaologin/common
// 어드민 키는 서버에서만 쓴다. 누구의 연결을 끊을지는 Supabase가 확인한 로그인 정보로만 정한다.

export type UnlinkResult = 'done' | 'signed_out' | 'failed';
type Config = { supabaseUrl?: string; supabaseKey?: string; adminKey?: string };

const NOT_LINKED = -101;

export async function unlinkKakao(authorization: string | null, { supabaseUrl, supabaseKey, adminKey }: Config, request: typeof fetch = fetch): Promise<UnlinkResult> {
  if (!authorization?.startsWith('Bearer ')) return 'signed_out';
  if (!supabaseUrl || !supabaseKey) return 'failed';
  try {
    const me = await request(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: supabaseKey, Authorization: authorization }, cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (me.status === 401 || me.status === 403) return 'signed_out';
    if (!me.ok) return 'failed';
    const identities: { provider?: string; identity_data?: { sub?: unknown } }[] = (await me.json())?.identities ?? [];
    const kakao = identities.find(({ provider }) => provider === PROVIDER_ID.kakao);
    if (!kakao) return 'done';

    const id = String(kakao.identity_data?.sub ?? '');
    if (!adminKey || !/^\d+$/.test(id)) {
      console.error('Kakao unlink is not possible:', adminKey ? 'unexpected member id' : 'KAKAO_ADMIN_KEY is missing');
      return 'failed';
    }
    const res = await request('https://kapi.kakao.com/v1/user/unlink', {
      method: 'POST',
      headers: { Authorization: `KakaoAK ${adminKey}` },
      body: new URLSearchParams({ target_id_type: 'user_id', target_id: id }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return 'done';
    // 사용자가 카카오에서 이미 연결을 끊은 경우
    const code = (await res.json().catch(() => null))?.code;
    if (code === NOT_LINKED) return 'done';
    console.error('Kakao unlink failed:', res.status, code);
    return 'failed';
  } catch (error) {
    console.error('Kakao unlink failed:', error instanceof Error ? error.name : 'unknown');
    return 'failed';
  }
}
