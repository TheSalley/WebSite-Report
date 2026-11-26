'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Globe, ListChecks, Settings, Activity, LayoutDashboard, ArrowUpRight } from 'lucide-react'
import ThemeToggle from './ThemeToggle'

const navItems = [
  { href: '/', label: '概览', icon: LayoutDashboard },
  { href: '/runs', label: '检测', icon: Activity },
  { href: '/sites', label: '站点', icon: Globe },
  { href: '/rules', label: '规则', icon: ListChecks },
  { href: '/reports/settings', label: '报告设置', icon: Settings }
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
        <div className="flex h-[5.5rem] items-center px-6">
          <Link href="/" aria-label="返回概览" className="flex max-w-full items-center">
            <img src="/logo.svg" alt="KUKA" className="h-7 w-auto max-w-full object-contain object-left" />
          </Link>
        </div>

        <div className="px-5">
          <div className="rounded-2xl border border-border/80 bg-background/65 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-foreground-subtle">Workspace</span>
              <span className="flex items-center gap-1.5 text-[10px] font-bold text-success">
                <span className="h-1.5 w-1.5 rounded-full bg-success ring-4 ring-success/15" />
                READY
              </span>
            </div>
            <p className="mt-3 text-[15px] font-extrabold leading-5 tracking-tight">网站交付检测台</p>
            <p className="mt-1 text-[11px] leading-4 text-foreground-muted">真实浏览器检测 · 规则管理 · 报告输出</p>
          </div>
        </div>

        <nav aria-label="主导航" className="mt-5 flex-1 space-y-1 px-4 py-2">
          <div className="mb-2 px-3 text-[10px] font-extrabold uppercase tracking-[0.18em] text-foreground-subtle">Menu</div>
          {navItems.map((item) => {
            const active = isActive(item.href)
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all ${
                  active
                    ? 'bg-foreground text-background shadow-sm'
                    : 'text-foreground-muted hover:bg-black/[0.04] hover:text-foreground dark:hover:bg-white/[0.055]'
                }`}
              >
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${active ? 'bg-white/10' : 'bg-black/[0.035] dark:bg-white/[0.05]'}`}>
                  <Icon className={`h-4 w-4 ${active ? 'text-background' : 'text-foreground-subtle group-hover:text-foreground'}`} />
                </span>
                {item.label}
                {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}
              </Link>
            )
          })}
        </nav>

        <div className="m-4 rounded-2xl bg-foreground p-4 text-background">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-background/55">Local first</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-primary" />
          </div>
          <p className="mt-2 text-sm font-bold leading-5">数据留在本机</p>
          <p className="mt-1 text-[11px] leading-4 text-background/55">站点、规则与检测记录存入本地 SQLite。</p>
        </div>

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
          <img src="/logo.svg" alt="KUKA" className="h-6 w-auto object-contain" />
          <span className="hidden text-[10px] font-extrabold uppercase tracking-[0.16em] text-foreground-subtle sm:inline">Website Report</span>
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
