'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Activity, FileText, Globe, LayoutDashboard, ListChecks } from 'lucide-react'
import ThemeToggle from './ThemeToggle'

const navItems = [
  { href: '/overview', label: '总览', icon: LayoutDashboard },
  { href: '/runs', label: '检测', icon: Activity },
  { href: '/sites', label: '站点', icon: Globe },
  { href: '/rules', label: '规则', icon: ListChecks },
  { href: '/reports/settings', label: '报告', icon: FileText }
]

export default function Shell({ children, version }: { children: React.ReactNode; version: string }) {
  const pathname = usePathname()
  const isShelf = pathname === '/'

  const isActive = (href: string) => {
    if (href === '/overview') return pathname === '/overview'
    return pathname.startsWith(href)
  }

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

      <header className="app-header">
        <div className="app-header-inner">
          <div className="app-brand">
            <Link href="/" aria-label="返回货架" className="app-brand-mark">
              <img src="/logo.svg" alt="KUKA · 易海创腾" />
            </Link>
            <span className="app-brand-index" aria-label={`网页质量档案，版本 ${version}`}>
              <span>WEBSITE QUALITY</span>
              <b>MONITORING DESK / {version}</b>
            </span>
          </div>

          <nav aria-label="主导航" className="app-nav">
            {navItems.map((item) => {
              const active = isActive(item.href)
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`app-nav-link${active ? ' is-active' : ''}`}
                >
                  <Icon aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </nav>

          <div className="app-header-actions">
            <Link href="/runs" className="app-launch-link">打开检测台 <span aria-hidden="true">↗</span></Link>
            <a className="app-sample-link" href="/puffle.html" target="_blank" rel="noreferrer">PUFFLE 样板</a>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main id="main-content" className="app-main">
        <div className="app-content">{children}</div>
      </main>
    </div>
  )
}
