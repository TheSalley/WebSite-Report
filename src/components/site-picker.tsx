'use client'

import * as React from 'react'
import { Check, Search, X } from 'lucide-react'
import type { Site } from '@/lib/types'
import { displayUrl } from '@/lib/display'

/** 单行高度与可视区高度：虚拟滚动按固定行高计算 */
const ROW_HEIGHT = 52
const VIEWPORT_HEIGHT = 240
/** 上下各多渲染几行，滚动时不出现空白 */
const OVERSCAN = 4

/**
 * 站点选择器：搜索 + 虚拟滚动。
 * 站点数量较多时只渲染可视区的行，避免一次性渲染上千个 DOM 节点。
 */
export function SitePicker({
  sites,
  value,
  onChange,
  autoFocus = false
}: {
  sites: Site[]
  value: string
  onChange: (value: string) => void
  autoFocus?: boolean
}) {
  const [query, setQuery] = React.useState('')
  const [scrollTop, setScrollTop] = React.useState(0)
  const [activeIndex, setActiveIndex] = React.useState(-1)
  const listRef = React.useRef<HTMLDivElement | null>(null)

  /** 统一按 id 倒序：最近添加的站点排在最前面，不受接口返回顺序影响 */
  const ordered = React.useMemo(() => [...sites].sort((a, b) => b.id - a.id), [sites])

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return ordered
    return ordered.filter((site) => {
      const url = displayUrl(site.url).toLowerCase()
      return (
        site.name.toLowerCase().includes(q) ||
        url.includes(q) ||
        (site.remark ?? '').toLowerCase().includes(q)
      )
    })
  }, [ordered, query])

  const selectedIndex = React.useMemo(
    () => filtered.findIndex((site) => String(site.id) === value),
    [filtered, value]
  )

  /** 把指定行滚动到可视区内（居中一点，避免贴边） */
  const scrollToIndex = React.useCallback((index: number) => {
    const el = listRef.current
    if (!el || index < 0) return
    const top = index * ROW_HEIGHT
    const bottom = top + ROW_HEIGHT
    if (top < el.scrollTop || bottom > el.scrollTop + VIEWPORT_HEIGHT) {
      el.scrollTop = Math.max(0, top - VIEWPORT_HEIGHT / 2 + ROW_HEIGHT / 2)
      setScrollTop(el.scrollTop)
    }
  }, [])

  // 切换搜索词时回到列表顶部，避免沿用上次的滚动位置
  React.useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = 0
    setScrollTop(0)
  }, [query])

  // 选中项变化时，让高亮行保持可见
  React.useEffect(() => {
    setActiveIndex(selectedIndex)
    if (selectedIndex >= 0) scrollToIndex(selectedIndex)
  }, [selectedIndex, scrollToIndex])

  const moveActive = (delta: number) => {
    if (filtered.length === 0) return
    const base = activeIndex < 0 ? (delta > 0 ? -1 : filtered.length) : activeIndex
    const next = Math.min(filtered.length - 1, Math.max(0, base + delta))
    setActiveIndex(next)
    scrollToIndex(next)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      moveActive(1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      moveActive(-1)
    } else if (e.key === 'Enter') {
      const site = filtered[activeIndex]
      if (site) {
        e.preventDefault()
        onChange(String(site.id))
      }
    }
  }

  // 只渲染可视区（含 overscan）内的行
  const maxStart = Math.max(0, filtered.length - 1)
  const startIndex = Math.min(maxStart, Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN))
  const endIndex = Math.min(filtered.length, Math.ceil((scrollTop + VIEWPORT_HEIGHT) / ROW_HEIGHT) + OVERSCAN)
  const visible = filtered.slice(startIndex, endIndex)

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-panel">
      <div className="relative border-b border-border/70">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-subtle" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          autoFocus={autoFocus}
          placeholder="搜索站点名称、网址或备注"
          aria-label="搜索站点"
          className="h-10 w-full rounded-t-lg bg-transparent pl-8 pr-9 text-sm text-foreground outline-none placeholder:text-foreground-subtle"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="清空搜索"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-foreground-subtle hover:bg-black/[0.05] hover:text-foreground dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="flex h-24 items-center justify-center px-4 text-center text-xs text-foreground-subtle">
          {ordered.length === 0 ? '还没有站点，请先在站点页添加。' : `没有匹配「${query}」的站点`}
        </div>
      ) : (
        <div
          ref={listRef}
          role="listbox"
          aria-label="站点列表"
          tabIndex={-1}
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          style={{ height: VIEWPORT_HEIGHT }}
          className="overflow-y-auto overscroll-contain"
        >
          <div style={{ height: filtered.length * ROW_HEIGHT, position: 'relative' }}>
            {visible.map((site, i) => {
              const index = startIndex + i
              const selected = String(site.id) === value
              const active = index === activeIndex
              return (
                <button
                  key={site.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => onChange(String(site.id))}
                  style={{ top: index * ROW_HEIGHT, height: ROW_HEIGHT }}
                  className={`absolute inset-x-0 flex items-center gap-2 border-b border-border/40 px-3 text-left transition-colors ${
                    selected
                      ? 'bg-primary-soft/70 text-primary-soft-foreground'
                      : active
                        ? 'bg-black/[0.045] dark:bg-white/[0.06]'
                        : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{site.name}</span>
                    <span className="mt-0.5 block truncate text-xs text-foreground-subtle">{displayUrl(site.url)}</span>
                  </span>
                  {selected && <Check className="h-4 w-4 shrink-0 text-primary" />}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-border/70 px-3 py-1.5 text-[11px] text-foreground-subtle">
        <span>{query ? `匹配 ${filtered.length} / 共 ${ordered.length} 个站点` : `共 ${ordered.length} 个站点`}</span>
        <span>↑↓ 选择 · Enter 确认</span>
      </div>
    </div>
  )
}
