// 로그인 화면으로 나갔다가 돌아온 주소와 브라우저 종류를 살핀다.

/** Google 앱을 게시하고 시험을 마쳐 열었다(2026-12-30). false로 바꾸면 공개 사이트에서 로그인 버튼을 숨긴다. */
export const LOGIN_OPEN = true;
export const showsLogin = (hostname: string, open: boolean = LOGIN_OPEN) => open || hostname !== 'mungcheck.vercel.app';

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
