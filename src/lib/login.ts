// 로그인 화면으로 나갔다가 돌아온 주소와 브라우저 종류를 살핀다.

export type LoginProvider = 'google' | 'kakao';

/**
 * Supabase에 등록한 이름. 기본 제공 kakao는 비즈 앱에서만 받을 수 있는 이메일을 늘 요청해 오류(KOE205)가 나므로,
 * 닉네임만 요청하는 맞춤 제공자(custom:kakao)를 쓴다.
 */
export const PROVIDER_ID = { google: 'google', kakao: 'custom:kakao' } as const satisfies Record<LoginProvider, string>;

type LoginUser = { is_anonymous?: boolean; email?: string; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> };

/** 어느 계정으로 로그인했는지 알아볼 수 있는 이름. 카카오는 이메일을 받지 않아 닉네임을 쓴다. */
export function describeUser(user: LoginUser): string {
  const provider = user.app_metadata?.provider === PROVIDER_ID.kakao ? '카카오' : 'Google';
  const { nickname, name } = user.user_metadata ?? {};
  const label = user.email || [nickname, name].find((v) => typeof v === 'string' && v);
  return label ? `${provider} · ${label}` : `${provider} 계정`;
}

export type LoginReturn = 'code' | 'cancelled' | 'failed' | null;

/** 오류는 주소의 ? 뒤나 # 뒤에 붙어 온다. */
export function readLoginReturn(search: string, hash: string): LoginReturn {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.replace(/^#/, ''));
  const error = query.get('error') ?? fragment.get('error');
  if (error) return error === 'access_denied' ? 'cancelled' : 'failed';
  return query.has('code') ? 'code' : null;
}

export type InApp = 'kakao' | 'other' | null;

/** Google은 앱 안에 열린 브라우저의 로그인을 막는다. */
export function detectInApp(userAgent: string): InApp {
  if (/KAKAOTALK/i.test(userAgent)) return 'kakao';
  return /NAVER\(inapp|Instagram|FBAN|FBAV|\bLine\//i.test(userAgent) ? 'other' : null;
}
