import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "얌얌체크 | 반려견 간식 성분 확인",
  description: "간식과 사료의 성분표를 찍으면 우리 아이의 질환과 알레르기에 맞춰 살펴볼 점을 알려 드립니다.",
  applicationName: "얌얌체크",
  appleWebApp: { capable: true, title: "얌얌체크" },
};

export const viewport: Viewport = {
  themeColor: "#f9f8f6",
  // iPhone 화면 아래쪽 막대의 높이(safe-area-inset-bottom)를 받아 아래 메뉴가 가려지지 않게 한다.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="antialiased">
      <body>{children}</body>
    </html>
  );
}
