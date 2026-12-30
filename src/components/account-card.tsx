'use client';

import { useEffect, useState } from 'react';
import { accountStore, type AccountState } from '@/lib/account';
import { detectInApp, type LoginProvider } from '@/lib/login';
import { card, focus, secondary, textButton } from './ui';

function GoogleLogo() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function KakaoLogo() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
      <path fill="#000" d="M12 3C6.48 3 2 6.54 2 10.9c0 2.82 1.87 5.29 4.68 6.69l-.96 3.53c-.08.31.27.56.54.38l4.22-2.8c.5.05 1 .08 1.52.08 5.52 0 10-3.53 10-7.88S17.52 3 12 3z" />
    </svg>
  );
}

/** 로그인은 선택이다. 켜져 있지 않거나 확인하지 못하면 아무것도 보여 주지 않는다. */
export function AccountCard({ account }: { account: AccountState }) {
  const [providers, setProviders] = useState<LoginProvider[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const inApp = detectInApp(navigator.userAgent);

  useEffect(() => {
    let stale = false;
    accountStore.loadProviders().then((value) => {
      if (!stale) setProviders(value);
    });
    return () => {
      stale = true;
    };
  }, []);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const message = <p role="status" className={account.message ? 'mt-3 text-[14px] leading-relaxed text-body' : 'sr-only'}>{account.message}</p>;
  if (!account.signedIn && providers.length === 0) return message;

  return (
    <section aria-labelledby="account" className={`mt-8 p-5 ${card}`}>
      {account.signedIn ? (
        <>
          <h2 id="account" className="text-[17px] font-bold">로그인했습니다</h2>
          {account.name && <p className="mt-1.5 break-all text-[15px] text-body">{account.name}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-x-6">
            <button type="button" className={textButton} disabled={busy} onClick={() => run(accountStore.signOut)}>로그아웃</button>
            <button
              type="button"
              className={`${textButton} ${confirming ? 'text-stop-text' : 'font-normal text-faint'}`}
              disabled={busy}
              onBlur={() => setConfirming(false)}
              onClick={() => (confirming ? run(accountStore.deleteAccount) : setConfirming(true))}
            >
              {confirming ? '계정과 기록 모두 삭제하기' : '계정 삭제'}
            </button>
          </div>
          {confirming && <p role="alert" className="mt-1 text-[14px] leading-relaxed text-stop-text">저장한 기록도 함께 지워지며 되돌릴 수 없습니다. 삭제하려면 한 번 더 눌러 주세요.</p>}
        </>
      ) : (
        <>
          <h2 id="account" className="text-[17px] font-bold">기록을 계정에 보관하기</h2>
          <p className="mt-1.5 text-[15px] leading-relaxed text-body">로그인하면 지금까지의 기록을 이어서 보관하고 다른 기기에서도 볼 수 있습니다. 로그인하지 않아도 모든 기능을 쓸 수 있습니다.</p>
          <div className="mt-4 flex flex-col gap-2.5">
            {providers.includes('kakao') && (
              <button type="button" disabled={busy} className={`flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#fee500] px-4 text-[15px] font-semibold text-black/85 disabled:opacity-60 ${focus}`} onClick={() => run(() => accountStore.signIn('kakao'))}>
                <KakaoLogo />
                카카오 로그인
              </button>
            )}
            {providers.includes('google') && !inApp && (
              <button type="button" disabled={busy} className={`${secondary} flex items-center justify-center gap-2.5`} onClick={() => run(() => accountStore.signIn('google'))}>
                <GoogleLogo />
                Google로 계속하기
              </button>
            )}
          </div>
          {providers.includes('google') && inApp && (
            <p className="mt-3 text-[14px] leading-relaxed text-muted">
              Google 로그인은 Safari나 Chrome에서만 됩니다. 여기에 쌓인 기록은 옮겨지지 않습니다.{' '}
              {inApp === 'kakao' && <a className={`inline-flex min-h-11 items-center font-semibold underline underline-offset-4 ${focus}`} href={`kakaotalk://web/openExternal?url=${encodeURIComponent(`${window.location.origin}/`)}`}>다른 브라우저로 열기</a>}
            </p>
          )}
          {providers.length > 1 && <p className="mt-3 text-[14px] leading-relaxed text-muted">카카오와 Google의 기록은 따로 보관됩니다. 늘 같은 방법으로 로그인해 주세요.</p>}
        </>
      )}
      {message}
    </section>
  );
}
