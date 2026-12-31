'use client';

import { useState, useSyncExternalStore } from 'react';
import { installStore, isKakaoTalk } from '@/lib/install';
import { card, focus, secondary } from './ui';

const STEPS = {
  iphone: ['Safari 화면의 공유 버튼(네모에서 화살표가 위로 나온 모양)을 누릅니다. 보이지 않으면 점 세 개 버튼을 먼저 누릅니다.', '목록에서 ‘홈 화면에 추가’를 고르고 ‘추가’를 누릅니다.'],
  android: ['브라우저의 메뉴 버튼(점 세 개나 줄 세 개)을 누릅니다.', '‘홈 화면에 추가’나 ‘앱 설치’를 고릅니다.'],
};

/** 홈 화면에 추가하는 방법. 이미 추가한 앱이나 컴퓨터에서는 보이지 않는다. */
export function InstallHelp() {
  const way = useSyncExternalStore(installStore.subscribe, installStore.get, installStore.getServer);
  const [open, setOpen] = useState(false);
  if (!way) return null;

  return (
    <div className="mb-3">
      <button
        type="button"
        aria-expanded={way === 'prompt' ? undefined : open}
        onClick={() => (way === 'prompt' ? void installStore.prompt() : setOpen(!open))}
        className={`min-h-11 rounded-lg border border-line-strong bg-white px-4 text-[14px] font-semibold text-body transition-colors hover:border-accent ${focus}`}
      >
        홈 화면에 얌얌체크 추가하기
      </button>
      {open && way !== 'prompt' && (
        <div className={`mt-3 p-5 text-left text-[15px] leading-relaxed text-body ${card}`}>
          {way === 'in_app' ? (
            <>
              <p>다른 앱 안에서 열린 화면에서는 추가할 수 없습니다. Safari나 Chrome에서 이 주소를 열어 주세요.</p>
              {isKakaoTalk() && (
                <a className={`${secondary} mt-4 flex w-full items-center justify-center`} href={`kakaotalk://web/openExternal?url=${encodeURIComponent(`${window.location.origin}/`)}`}>다른 브라우저로 열기</a>
              )}
            </>
          ) : (
            <ol className="list-decimal space-y-1.5 pl-5">
              {STEPS[way].map((step) => <li key={step}>{step}</li>)}
            </ol>
          )}
          {way === 'iphone' && <p className="mt-3 text-[14px] text-muted">iPhone에서는 홈 화면의 얌얌체크와 Safari의 기록이 따로 저장됩니다. 로그인하면 두 곳에서 같은 기록을 볼 수 있습니다.</p>}
        </div>
      )}
    </div>
  );
}
