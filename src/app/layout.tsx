import type { Metadata } from "next";
import "./globals.css";
import Shell from "@/components/Shell";
import { ConfirmProvider } from "@/components/confirm";
import { APP_VERSION } from "@/lib/version";

export const metadata: Metadata = {
  title: "易海创腾 网站交付检测台",
  description: "使用真实浏览器检查网站交付质量，管理检测规则，并生成可复核的检测报告。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <ConfirmProvider>
          <Shell version={APP_VERSION}>{children}</Shell>
        </ConfirmProvider>
      </body>
    </html>
  );
}
