'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Globe, ListChecks, Settings, Activity, LayoutDashboard } from 'lucide-react'
import ThemeToggle from './ThemeToggle'

const navItems = [
  { href: '/', label: '工作台', group: '执行台', icon: LayoutDashboard },
  { href: '/runs', label: '检测记录', group: '执行台', icon: Activity },
  { href: '/sites', label: '检测对象', group: '标准配置', icon: Globe },
  { href: '/rules', label: '规则标准', group: '标准配置', icon: ListChecks },
  { href: '/reports/settings', label: '报告模板', group: '交付', icon: Settings }
]

export default function Shell({ children, version }: { children: React.ReactNode; version: string }) {
  const pathname = usePathname()

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/'
    return pathname.startsWith(href)
  }

  return (
    <div className="app-shell flex min-h-screen text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-full focus:bg-foreground focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-background"
      >
        跳到主要内容
      </a>
      <aside className="app-sidebar fixed inset-y-0 left-0 z-20 hidden w-[17rem] flex-col border-r border-border/80 bg-panel/85 backdrop-blur-xl lg:flex">
        <div className="flex h-[5rem] items-center px-6">
          <Link href="/" aria-label="返回概览" className="brand-lockup flex max-w-full items-center">
            <img src="/logo.svg" alt="易海创腾" className="h-6 w-auto max-w-full object-contain object-left" />
          </Link>
        </div>

        <div className="sidebar-context px-6">
          <div className="sidebar-context__eyebrow"><span>质量控制</span><span>网站交付</span></div>
          <p>网站交付<br />检测中心</p>
          <span className="sidebar-context__caption">站点 · 标准 · 证据 · 报告</span>
        </div>

        <nav aria-label="主导航" className="app-sidebar__nav mt-7 flex-1 space-y-1 px-4 py-2">
          {navItems.map((item, index) => {
            const active = isActive(item.href)
            const Icon = item.icon
            return (
              <div key={item.href}>
                {(index === 0 || navItems[index - 1]?.group !== item.group) && (
                  <div className="sidebar-nav-label">{item.group}</div>
                )}
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-white/[0.08] text-white'
                      : 'text-foreground-muted hover:bg-white/[0.045] hover:text-white'
                  }`}
                >
                  <span className="sidebar-nav-icon"><Icon className="h-4 w-4" /></span>
                  {item.label}
                  {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}
                </Link>
              </div>
            )
          })}
        </nav>

        <div className="flex items-center justify-between border-t border-border p-4">
          <ThemeToggle />
          <span className="flex items-center gap-1.5 text-[11px] text-foreground-subtle">
            <span>版本</span>
            <span>v{version}</span>
          </span>
        </div>
      </aside>

      <div className="app-topbar fixed inset-x-0 top-0 z-20 flex h-16 items-center justify-between border-b border-border/80 bg-panel/90 px-4 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-2.5">
          <img src="/logo.svg" alt="易海创腾" className="h-6 w-auto object-contain" />
          <span className="text-xs font-bold tracking-wide text-foreground-muted sm:text-sm">网站交付检测台</span>
        </div>
        <ThemeToggle />
      </div>

      <nav aria-label="移动端导航" className="app-bottomnav fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-border/80 bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
        {navItems.map((item) => {
          const active = isActive(item.href)
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center gap-1 py-2.5 text-[10px] transition-colors ${
                active ? 'font-extrabold text-foreground' : 'font-medium text-foreground-subtle'
              }`}
            >
              <Icon className={`h-[18px] w-[18px] ${active ? 'text-primary' : ''}`} />
              {item.label}
              {active && <span className="absolute bottom-1 h-0.5 w-4 rounded-full bg-primary" />}
            </Link>
          )
        })}
      </nav>

      <main id="main-content" className="app-main min-h-screen w-full lg:pl-[17rem]">
        <div className="mx-auto w-full max-w-[88rem] px-4 pb-28 pt-24 sm:px-6 lg:px-10 lg:py-10">{children}</div>
      </main>
    </div>
  )
}
