'use client'

import * as React from 'react'
import Link from 'next/link'
import { ArrowRight, Activity, Globe, ListChecks, ShieldCheck, Play, Sparkles } from 'lucide-react'
import { Card, Empty, PageHeader, StatusBadge } from '@/components/ui'
import { TaskProgressBar } from '@/components/task-progress'
import type { RuleSet, Site } from '@/lib/types'
import type { TaskRow } from '@/lib/runs-view'
import { fmtTime } from '@/lib/runs-view'
import { displayUrl } from '@/lib/display'
import { fetchJson, friendlyError } from '@/lib/client-fetch'

type TaskListResponse = {
  items: TaskRow[]
  total: number
  running: number
}

export default function OverviewPage() {
  const [tasks, setTasks] = React.useState<TaskRow[]>([])
  const [sites, setSites] = React.useState<Site[]>([])
  const [ruleSets, setRuleSets] = React.useState<RuleSet[]>([])
  const [total, setTotal] = React.useState(0)
  const [running, setRunning] = React.useState(0)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState('')

  const load = React.useCallback(async () => {
    try {
      const [taskData, siteData, setData] = await Promise.all([
        fetchJson<TaskListResponse>('/api/tasks?page=1&pageSize=6'),
        fetchJson<Site[]>('/api/sites'),
        fetchJson<RuleSet[]>('/api/rulesets')
      ])
      setTasks(taskData.items)
      setTotal(taskData.total)
      setRunning(taskData.running)
      setSites(siteData)
      setRuleSets(setData)
      setError('')
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const tick = async () => {
      await load()
      if (!stopped && running > 0) timer = setTimeout(tick, 4000)
    }
    void tick()
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
    }
  }, [load, running])

  const ruleCount = ruleSets.reduce((sum, set) => sum + (set.ruleCount ?? 0), 0)
  const latest = tasks[0]
  const canStart = sites.length > 0 && ruleSets.length > 0
  const latestFinished = tasks.find((task) => task.status === 'success' || task.status === 'failed' || task.status === 'stopped')
  const completedChecks = latestFinished ? latestFinished.passCount + latestFinished.failCount : 0
  const latestPassRate = completedChecks > 0 && latestFinished
    ? Math.round((latestFinished.passCount / completedChecks) * 100)
    : null

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Website Report / Overview"
        title="把网站交付，检查得更清楚。"
        description="从站点录入、规则分组到真实浏览器检测与报告输出，一次完成。"
      />

      {error && <div className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger-soft-foreground">{error}</div>}

      <section className="hero-card rounded-[2rem] px-6 py-7 text-white shadow-lg sm:px-9 sm:py-9 lg:px-11 lg:py-11">
        <div className="grid gap-9 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)] lg:items-end">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-white/45">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Compliance studio
            </div>
            <h2 className="display-title mt-5 max-w-3xl text-[2.5rem] text-white sm:text-[3.8rem] lg:text-[4.5rem]">
              每一次交付，
              <br />
              都有据可查<span className="text-primary">。</span>
            </h2>
            <p className="mt-5 max-w-xl text-sm leading-6 text-white/55">
              自动检查 SEO、性能与内容交付项，用统一规则沉淀标准，用清晰报告完成验收。
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href={canStart ? '/runs' : '/sites'}
                className="inline-flex h-12 items-center gap-2.5 rounded-full bg-primary px-6 text-sm font-bold text-white shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5 hover:bg-primary-hover"
              >
                <Play className="h-4 w-4 fill-current" />
                {canStart ? '开始检测' : '先添加站点'}
              </Link>
              <Link
                href="/runs"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-5 text-sm font-semibold text-white/85 backdrop-blur-sm transition-colors hover:border-white/30 hover:bg-white/[0.12]"
              >
                查看检测记录
                <ArrowRight className="h-4 w-4" />
              </Link>
              {running > 0 && (
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold text-white/80">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" />
                  {running} 个任务运行中
                </span>
              )}
            </div>
          </div>

          <div className="relative">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/40">
              <span>Latest snapshot</span>
              <span className="film-mark h-2 w-14 opacity-30" aria-hidden />
            </div>
            <div className="mt-7 flex items-end justify-between gap-4">
              <div>
                <div className="text-[11px] font-semibold text-white/45">最近一次通过率</div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="stage-number text-6xl text-white">{latestPassRate ?? '—'}</span>
                  <span className="text-lg font-bold text-primary">%</span>
                </div>
              </div>
              <div className="mb-1 text-right text-xs leading-5 text-white/45">
                {latestFinished ? (
                  <>
                    <div>{latestFinished.site?.name ?? `站点 #${latestFinished.siteId}`}</div>
                    <div className="tabular-nums">{fmtTime(latestFinished.startedAt)}</div>
                  </>
                ) : (
                  <div>还没有完成记录</div>
                )}
              </div>
            </div>
            <div className="mt-6 grid grid-cols-3 divide-x divide-white/10 border-t border-white/10 pt-4">
              <div>
                <div className="text-[10px] text-white/35">站点</div>
                <div className="mt-1 text-lg font-bold tabular-nums">{loading ? '—' : sites.length}</div>
              </div>
              <div className="pl-4">
                <div className="text-[10px] text-white/35">记录</div>
                <div className="mt-1 text-lg font-bold tabular-nums">{loading ? '—' : total}</div>
              </div>
              <div className="pl-4">
                <div className="text-[10px] text-white/35">规则</div>
                <div className="mt-1 text-lg font-bold tabular-nums">{loading ? '—' : ruleCount}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {!loading && (sites.length === 0 || ruleSets.length === 0) && (
        <Card className="border-primary/20 bg-primary-soft/30 p-5">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white">
              <Sparkles className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-extrabold">准备开始第一次检测</h2>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-foreground-muted">
                {sites.length === 0 && (
                  <span>先添加检测站点。<Link className="ml-1 font-bold text-primary hover:underline" href="/sites">去添加</Link></span>
                )}
                {ruleSets.length === 0 && (
                  <span>再配置检测规则。<Link className="ml-1 font-bold text-primary hover:underline" href="/rules">去配置</Link></span>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(18rem,0.45fr)]">
        <div className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="eyebrow mb-2">Recent runs</div>
              <h2 className="text-xl font-extrabold tracking-tight">最近检测</h2>
            </div>
            <Link href="/runs" className="inline-flex items-center gap-1 text-xs font-bold text-foreground-muted transition-colors hover:text-primary">
              查看全部 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <Card className="p-8 text-center text-sm text-foreground-subtle">加载中…</Card>
          ) : tasks.length === 0 ? (
            <Empty
              icon={<ShieldCheck className="h-7 w-7" />}
              title="还没有检测记录"
              description="添加站点并选择规则后，从检测页开始第一次检测。"
            />
          ) : (
            <Card className="divide-y divide-border overflow-hidden">
              {tasks.map((task) => {
                const taskChecks = task.passCount + task.failCount
                const rate = taskChecks > 0 ? Math.round((task.passCount / taskChecks) * 100) : null
                return (
                  <Link
                    key={task.id}
                    href={`/runs/${task.id}`}
                    className="group grid gap-3 px-5 py-4 transition-colors hover:bg-primary-soft/25 sm:grid-cols-[minmax(0,1fr)_5.5rem_auto] sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[15px] font-bold">{task.site?.name ?? `站点 #${task.siteId}`}</span>
                        <StatusBadge status={task.status} />
                      </div>
                      <div className="mt-1 truncate text-xs text-foreground-subtle">{displayUrl(task.site?.url ?? '')}</div>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-foreground-muted sm:block sm:text-right">
                      <span className={rate !== null && rate >= 80 ? 'text-success' : 'text-foreground'}>
                        {rate !== null ? `${rate}%` : '—'}
                      </span>
                      <span className="text-foreground-subtle sm:mt-0.5 sm:block">
                        {task.passCount} 通过 / {task.failCount} 失败
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs tabular-nums text-foreground-subtle sm:justify-end">
                      <span>{fmtTime(task.startedAt)}</span>
                      <ArrowRight className="h-4 w-4 text-border-strong transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    </div>
                  </Link>
                )
              })}
            </Card>
          )}
        </div>

        <aside className="space-y-3">
          <div>
            <div className="eyebrow mb-2">Shortcuts</div>
            <h2 className="text-xl font-extrabold tracking-tight">快速入口</h2>
          </div>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-1">
            {[
              { label: '站点管理', note: '录入与维护', value: sites.length, icon: Globe, href: '/sites' },
              { label: '检测任务', note: '执行与查看', value: total, icon: Activity, href: '/runs' },
              { label: '规则分组', note: '定义检测范围', value: ruleSets.length, icon: ListChecks, href: '/rules' }
            ].map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className="panel group flex items-center gap-3 rounded-2xl px-4 py-3.5 transition-all hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-md"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{item.label}</span>
                    <span className="mt-0.5 block text-[11px] text-foreground-subtle">{item.note}</span>
                  </span>
                  <span className="text-lg font-extrabold tabular-nums text-foreground-subtle group-hover:text-primary">{loading ? '—' : item.value}</span>
                </Link>
              )
            })}
          </div>
          <div className="rounded-2xl bg-foreground p-5 text-background">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-background/40">Tip</div>
            <p className="mt-3 text-sm font-bold leading-6">先在「规则」中确认分组，再开始检测，报告口径会更稳定。</p>
            <Link href="/rules" className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary">
              查看规则 <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </aside>
      </section>

      {latest?.status === 'running' && latest.progress && (
        <Link href={`/runs/${latest.id}`} className="hero-card block rounded-2xl px-5 py-4 text-white transition-transform hover:-translate-y-0.5">
          <div className="mb-2.5 flex items-center justify-between gap-4">
            <span className="text-sm font-bold">正在检测 {latest.site?.name ?? `站点 #${latest.siteId}`}</span>
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">Live</span>
          </div>
          <TaskProgressBar progress={latest.progress} />
        </Link>
      )}
    </div>
  )
}
