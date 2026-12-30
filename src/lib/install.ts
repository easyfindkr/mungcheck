import { detectInApp, type InApp } from './login.ts';

// 홈 화면에 추가하기. Android의 Chrome은 앱이 직접 추가 창을 열 수 있고, iPhone은 방법만 안내할 수 있다.

export type InstallWay = 'prompt' | 'iphone' | 'android' | 'in_app' | null;
type InstallPrompt = Event & { prompt: () => Promise<unknown> };

/** null이면 이미 추가한 앱이거나 컴퓨터라서 안내하지 않는다. */
export function chooseInstallWay({ userAgent, installed, canPrompt }: { userAgent: string; installed: boolean; canPrompt: boolean }): InstallWay {
  if (installed) return null;
  if (canPrompt) return 'prompt';
  if (detectInApp(userAgent)) return 'in_app';
  if (/iPhone|iPod|iPad/.test(userAgent)) return 'iphone';
  return /Android/.test(userAgent) ? 'android' : null;
}

let saved: InstallPrompt | null = null;
let done = false;
let listening = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export const installStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    if (!listening) {
      listening = true;
      window.addEventListener('beforeinstallprompt', (event) => {
        // 브라우저가 스스로 띄우는 알림 대신 보호자가 누를 때 연다.
        event.preventDefault();
        saved = event as InstallPrompt;
        notify();
      });
      window.addEventListener('appinstalled', () => {
        saved = null;
        done = true;
        notify();
      });
    }
    return () => {
      listeners.delete(listener);
    };
  },
  get(): InstallWay {
    const installed = done || window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
    return chooseInstallWay({ userAgent: navigator.userAgent, installed, canPrompt: saved !== null });
  },
  getServer: (): InstallWay => null,
  /** 추가 창은 한 번만 열 수 있다. 취소하면 그 뒤에는 방법을 글로 안내한다. */
  async prompt() {
    const event = saved;
    saved = null;
    await event?.prompt();
    notify();
  },
};

export const isKakaoTalk = (): boolean => (detectInApp(navigator.userAgent) satisfies InApp) === 'kakao';
