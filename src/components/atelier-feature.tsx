'use client'

import * as React from 'react'
import type { ShelfItem } from '@/components/atelier-shelf'

/** 判定「空白」：点击落在滚动容器的留白上（而非内容列内部）才算。 */
function isBlankClick(event: React.MouseEvent<HTMLElement>) {
  const target = event.target as HTMLElement
  if (target.closest('button, a, input, select, textarea, label, summary, [role="dialog"], .ui-dialog')) return false
  return !target.closest('.feature-inner')
}

/**
 * 功能层：点开壁龛后就地铺开的完整界面。
 * 与货架舞台同级叠放（更高 z-index），关闭时退回货架。
 * 支持三种退出方式：左上「返回货架」、右上 ×、点内容区空白处。
 */
export default function AtelierFeature({
  items,
  feature,
  onClose,
  children
}: {
  items: ReadonlyArray<ShelfItem>
  feature: string | null
  onClose: () => void
  children: React.ReactNode
}) {
  const item = feature ? items.find((it) => it.key === feature) : null

  React.useEffect(() => {
    if (!feature) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [feature, onClose])

  return (
    <div className={`atelier-feature${feature ? ' on' : ''}`} aria-hidden={!feature}>
      {feature && (
        <>
          <header className="feature-bar">
            <button type="button" className="feature-back" onClick={onClose}>
              <svg viewBox="0 0 12 10" aria-hidden="true">
                <path d="M5.5 1 1 5l4.5 4M1 5h10" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              返回货架
            </button>
            <div className="feature-heading">
              <p className="feature-eyebrow">{item?.eyebrow ?? ''}</p>
              <h2 className="feature-title">
                {item?.title ?? ''} <em>{item?.accent ?? ''}</em>
              </h2>
            </div>
            <button type="button" className="feature-close" onClick={onClose} aria-label="关闭">
              <svg viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2 2l8 8M10 2l-8 8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </button>
          </header>
          <div
            className="feature-body"
            onClick={(event) => {
              if (isBlankClick(event)) onClose()
            }}
          >
            <div className="feature-inner">{children}</div>
          </div>
        </>
      )}
    </div>
  )
}
