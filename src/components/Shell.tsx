'use client'

import * as React from 'react'
import { usePathname } from 'next/navigation'

/**
 * 站点外壳。
 *
 * 首页（/）就是完整的货架舞台，自带品牌、导航与全部功能层，
 * 因此不再包一层 header，也不再渲染任何子页面。
 * 其余路由只剩报告预览这类独立页面，保持原样输出。
 */
export default function Shell({ children }: { children: React.ReactNode; version?: string }) {
  const pathname = usePathname()
  const isShelf = pathname === '/'

  if (isShelf) {
    return <>{children}</>
  }

  return (
    <div className="app-shell min-h-screen text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-full focus:bg-foreground focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-background"
      >
        跳到主要内容
      </a>
      <main id="main-content" className="app-main">
        <div className="app-content">{children}</div>
      </main>
    </div>
  )
}
