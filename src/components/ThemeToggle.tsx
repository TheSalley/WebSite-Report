'use client'

import { Moon, Sun, Monitor } from 'lucide-react'
import { useTheme } from '@/lib/theme'

export default function ThemeToggle() {
  const { theme, setTheme } = useTheme()

  const next: Record<string, 'light' | 'dark' | 'auto'> = {
    light: 'dark',
    dark: 'auto',
    auto: 'light'
  }
  const Icon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor
  const label = theme === 'light' ? '浅色' : theme === 'dark' ? '深色' : '跟随系统'

  return (
    <button
      onClick={() => setTheme(next[theme])}
      title={`主题：${label}（点击切换）`}
      aria-label={`当前${label}模式，点击切换主题`}
      className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border text-foreground-muted transition-colors hover:border-border-strong hover:bg-black/[0.04] hover:text-foreground dark:hover:bg-white/[0.06]"
    >
      <Icon className="h-4 w-4" />
    </button>
  )
}
