import { PROFILE_KEY, type Gender } from './saved-profile.ts';

// 성별에 따른 색상 테마. 색은 globals.css에 있다. 여성만 분홍이고 남성, 모름, 선택 안함은 기본 청록이다(Figma colors).

const PAPER = { teal: '#f8faf9', pink: '#fff8f6' };

export const themeOf = (gender: Gender | null): keyof typeof PAPER => (gender === 'female' ? 'pink' : 'teal');

/** 첫 화면을 그리기 전에 실행한다. 저장한 정보가 없거나 읽을 수 없으면 기본 색을 쓴다. */
export const THEME_SCRIPT = `try{if(JSON.parse(localStorage.getItem("${PROFILE_KEY}")).gender==="female")document.documentElement.dataset.theme="pink"}catch(e){}`;

export function applyTheme(gender: Gender | null) {
  const theme = themeOf(gender);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAPER[theme]);
}
