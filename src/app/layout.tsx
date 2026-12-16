import type { Metadata } from "next";
import "./globals.css";
import "./atelier.css";
import Shell from "@/components/Shell";
import { ConfirmProvider } from "@/components/confirm";
import { APP_VERSION } from "@/lib/version";

export const metadata: Metadata = {
  title: "网站合规性检测",
  description: "自动化网站合规性检测：真实浏览器渲染、规则库与分组、检测与报告导出",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <head>
        <link rel="preload" href="/fonts/newsreader-roman.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="min-h-full flex flex-col">
        <ConfirmProvider>
          <Shell version={APP_VERSION}>{children}</Shell>
        </ConfirmProvider>
      </body>
    </html>
  );
}
