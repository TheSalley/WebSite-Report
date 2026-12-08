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
  const variants: Record<string, string> = {
    default:
      'bg-primary text-primary-foreground shadow-sm shadow-primary/25 hover:bg-primary-hover hover:shadow-md hover:shadow-primary/20',
    outline:
      'border border-border-strong bg-transparent text-foreground hover:border-foreground/40 hover:bg-black/[0.035] dark:hover:bg-white/[0.07]',
    ghost: 'text-foreground-muted hover:bg-black/[0.045] hover:text-foreground dark:hover:bg-white/[0.08]',
    danger: 'bg-danger text-white shadow-sm hover:opacity-90',
    success: 'bg-success text-white shadow-sm hover:opacity-90'
  }
  const sizes: Record<string, string> = {
    sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
    md: 'h-10 px-5 text-sm gap-2 rounded-xl',
    lg: 'h-11 px-6 text-sm gap-2 rounded-full'
  }
  return (
    <button
      className={`inline-flex shrink-0 items-center justify-center font-semibold transition-all disabled:pointer-events-none disabled:opacity-45 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    />
  )
}

/* ── Input ── */
export function Input({ className = '', ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`h-10 w-full rounded-xl border border-border bg-panel px-3.5 text-sm text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] outline-none transition placeholder:text-foreground-subtle hover:border-border-strong focus:border-primary focus:ring-4 focus:ring-primary/10 dark:shadow-none ${className}`}
      {...props}
    />
  )
}

export function Textarea({ className = '', ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full rounded-xl border border-border bg-panel px-3.5 py-2.5 text-sm text-foreground outline-none transition placeholder:text-foreground-subtle hover:border-border-strong focus:border-primary focus:ring-4 focus:ring-primary/10 ${className}`}
      {...props}
    />
  )
}

export function Label({ className = '', ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={`block text-xs font-bold tracking-wide text-foreground-muted ${className}`} {...props} />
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
      className={`h-10 rounded-xl border border-border bg-panel px-3 text-sm text-foreground outline-none transition hover:border-border-strong focus:border-primary focus:ring-4 focus:ring-primary/10 ${className}`}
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
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
        checked ? 'bg-foreground' : 'bg-border-strong/70'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
        }`}
      />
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
  const colors: Record<string, string> = {
    green: 'bg-success-soft text-success-soft-foreground ring-1 ring-inset ring-success/15',
    amber: 'bg-warning-soft text-warning-soft-foreground ring-1 ring-inset ring-warning/15',
    red: 'bg-danger-soft text-danger-soft-foreground ring-1 ring-inset ring-danger/15',
    gray: 'bg-black/[0.055] text-foreground-muted ring-1 ring-inset ring-black/[0.04] dark:bg-white/[0.07] dark:ring-white/[0.06]',
    blue: 'bg-primary-soft text-primary-soft-foreground ring-1 ring-inset ring-primary/15'
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold leading-none ${colors[color]}`}>
      {children}
    </span>
  )
}

/* ── Card ── */
export function Card({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={`panel rounded-2xl ${className}`}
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#07111f]/65 backdrop-blur-md" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`dialog-panel relative w-full ${width} overflow-hidden rounded-2xl border border-border bg-panel shadow-2xl shadow-black/25`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-5 py-4">
          <h3 className="text-lg font-extrabold tracking-tight">{title}</h3>
          <div className="flex shrink-0 items-center gap-1.5">
            {actions}
            <button
              onClick={onClose}
              className="rounded-full p-1.5 text-foreground-subtle transition-colors hover:bg-black/[0.05] hover:text-foreground dark:hover:bg-white/[0.08]"
              aria-label="关闭"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-border px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

/* ── Empty state ── */
export function Empty({ icon, title, description }: { icon?: React.ReactNode; title: string; description?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border-strong bg-panel/65 py-16 text-center">
      {icon && <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">{icon}</div>}
      <div className="text-sm font-bold text-foreground-muted">{title}</div>
      {description && <div className="max-w-sm text-xs leading-5 text-foreground-subtle">{description}</div>}
    </div>
  )
}

/* ── Spinner ── */
export function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-primary dark:border-zinc-700 ${className}`}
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
    <header className="page-header flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-2.5">{eyebrow}</div>}
        <h1 className="display-title text-[2rem] text-foreground sm:text-[2.55rem]">{title}</h1>
        {description && <p className="mt-2.5 max-w-2xl text-sm leading-6 text-foreground-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
