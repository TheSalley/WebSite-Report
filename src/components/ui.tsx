'use client'

import * as React from 'react'
import { X } from 'lucide-react'

/* ── Button ── */
export function Button({
  className = '',
  variant = 'default',
  size = 'md',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'outline' | 'ghost' | 'danger' | 'success'
  size?: 'sm' | 'md' | 'lg'
}) {
  return (
    <button
      className={`ui-button ui-button--${variant} ui-button--${size} ${className}`}
      {...props}
    />
  )
}

/* ── Input ── */
export function Input({ className = '', ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`ui-input ${className}`}
      {...props}
    />
  )
}

export function Textarea({ className = '', ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`ui-textarea ${className}`}
      {...props}
    />
  )
}

export function Label({ className = '', ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={`ui-label ${className}`} {...props} />
}

/* ── Select ── */
export function Select({
  value,
  onChange,
  options,
  className = ''
}: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  className?: string
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`ui-select ${className}`}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

/* ── Switch ── */
export function Switch({ checked, onCheckedChange }: { checked: boolean; onCheckedChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className={`ui-switch${checked ? ' is-checked' : ''}`}
    >
      <span />
    </button>
  )
}

/* ── Badge ── */
export function Badge({
  children,
  color = 'gray'
}: {
  children: React.ReactNode
  color?: 'green' | 'amber' | 'red' | 'gray' | 'blue'
}) {
  return (
    <span className={`ui-badge ui-badge--${color}`}>
      {children}
    </span>
  )
}

/* ── Card ── */
export function Card({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={`ui-card panel ${className}`}
    >
      {children}
    </div>
  )
}

/* ── Dialog ── */
export function Dialog({
  open,
  onClose,
  title,
  children,
  actions,
  footer,
  width = 'max-w-lg'
}: {
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
  /** 标题栏右侧的操作区（渲染在关闭按钮之前） */
  actions?: React.ReactNode
  footer?: React.ReactNode
  width?: string
}) {
  if (!open) return null
  return (
    <div className="ui-dialog-layer fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="ui-dialog-backdrop absolute inset-0" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`ui-dialog relative w-full ${width}`}
      >
        <div className="ui-dialog-header flex items-center justify-between gap-3 border-b border-border/70 px-5 py-4">
          <h3 className="text-lg font-extrabold tracking-tight">{title}</h3>
          <div className="flex shrink-0 items-center gap-1.5">
            {actions}
            <button
              onClick={onClose}
              className="ui-dialog-close rounded-full p-1.5 text-foreground-subtle transition-colors"
              aria-label="关闭"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="ui-dialog-content max-h-[70vh] overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="ui-dialog-footer flex justify-end gap-2 border-t border-border px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

/* ── Empty state ── */
export function Empty({ icon, title, description }: { icon?: React.ReactNode; title: string; description?: string }) {
  return (
    <div className="ui-empty flex flex-col items-center justify-center gap-3 text-center">
      {icon && <div className="ui-empty-icon flex items-center justify-center rounded-full bg-primary-soft text-primary">{icon}</div>}
      <div className="ui-empty-title text-sm font-bold text-foreground-muted">{title}</div>
      {description && <div className="ui-empty-description max-w-sm text-xs leading-5 text-foreground-subtle">{description}</div>}
    </div>
  )
}

/* ── Spinner ── */
export function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      className={`ui-spinner inline-block h-4 w-4 animate-spin rounded-full border-2 ${className}`}
    />
  )
}

/* ── 状态徽章（检测结果） ── */
export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; color: 'green' | 'amber' | 'red' | 'gray' | 'blue' }> = {
    pass: { label: '通过', color: 'green' },
    warn: { label: '通过', color: 'green' },
    fail: { label: '失败', color: 'red' },
    skip: { label: '跳过', color: 'gray' },
    verify: { label: '待验收', color: 'blue' },
    success: { label: '成功', color: 'green' },
    running: { label: '运行中', color: 'blue' },
    pending: { label: '排队中', color: 'gray' },
    failed: { label: '失败', color: 'red' },
    stopped: { label: '已停止', color: 'gray' }
  }
  const item = map[status] ?? { label: status, color: 'gray' as const }
  return <Badge color={item.color}>{item.label}</Badge>
}

/* ── 页面头 ── */
export function PageHeader({
  title,
  description,
  actions,
  eyebrow
}: {
  title: string
  description?: string
  actions?: React.ReactNode
  eyebrow?: string
}) {
  return (
    <header className="page-heading">
      <div className="page-heading-copy min-w-0">
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="display-title">{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="page-heading-actions flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
