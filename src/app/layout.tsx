import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./atelier.css";
import Shell from "@/components/Shell";
import { ConfirmProvider } from "@/components/confirm";

export const metadata: Metadata = {
  title: "网站合规性检测",
  description: "自动化网站合规性检测：真实浏览器渲染、规则库与分组、检测与报告导出",
};

export const viewport: Viewport = {
  themeColor: "#0f0b08",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="dark h-full antialiased">
      <head>
        <link rel="preload" href="/fonts/newsreader-roman.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/dmsans-roman.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="min-h-full flex flex-col">
        <ConfirmProvider>
          <Shell>{children}</Shell>
        </ConfirmProvider>
      </body>
    </html>
  );
}
