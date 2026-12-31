import type { MetadataRoute } from 'next';

// 홈 화면에 추가했을 때의 이름, 아이콘, 첫 화면. id를 바꾸면 이미 추가한 앱과 다른 앱이 된다.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: '얌얌체크',
    short_name: '얌얌체크',
    description: '간식과 사료의 성분표를 찍으면 우리 아이의 질환과 알레르기에 맞춰 살펴볼 점을 알려 드립니다.',
    lang: 'ko',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f8faf9',
    theme_color: '#f8faf9',
    icons: [
      { src: '/icons/face-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/face-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/face-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
