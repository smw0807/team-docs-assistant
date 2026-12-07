import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Folio · 팀 문서 어시스턴트", template: "%s · Folio" },
  description: "팀 공유 드라이브에서 문서를 검색하고 읽고 편집하세요.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
