import type { Metadata } from 'next';
import { SharedResultPage } from '@/components/shared-result';

export const metadata: Metadata = {
  title: '공유받은 간식 성분 결과 | 얌얌체크',
  description: '가족이나 친구가 얌얌체크로 확인한 반려견 간식 성분 결과입니다.',
  robots: { index: false },
};

export default function SharePage() {
  return <SharedResultPage />;
}
