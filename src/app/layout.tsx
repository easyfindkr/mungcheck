import type { Metadata, Viewport } from "next";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "얌얌체크 | 반려견 간식 성분 확인",
  description: "간식과 사료의 성분표를 찍으면 우리 아이의 질환과 알레르기에 맞춰 살펴볼 점을 알려 드립니다.",
  applicationName: "얌얌체크",
  appleWebApp: { capable: true, title: "얌얌체크" },
};

export const viewport: Viewport = {
  themeColor: "#f8faf9",
  // iPhone 화면 아래쪽 막대의 높이(safe-area-inset-bottom)를 받아 아래 메뉴가 가려지지 않게 한다.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="antialiased" suppressHydrationWarning>
      <head>
        {/* 저장한 성별의 색을 첫 화면이 그려지기 전에 입혀 색이 바뀌며 깜빡이지 않게 한다. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
