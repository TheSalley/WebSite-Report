'use client'

import * as React from 'react'
import Link from 'next/link'
import { ArrowRight, Activity, Globe, ListChecks, Play, ShieldCheck } from 'lucide-react'
import { Empty, PageHeader, StatusBadge } from '@/components/ui'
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
  const setupHref = sites.length === 0 ? '/sites' : '/rules'
  const startHref = canStart ? '/runs' : setupHref
  const startLabel = canStart ? '新建检测' : sites.length === 0 ? '添加检测站点' : '配置规则集'
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="质量控制 / 工作台"
        title="交付检测"
        description="从当前任务进入证据，再回到站点与检测标准。"
        actions={
          <Link
            href={startHref}
            className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-bold transition-colors ${
              canStart ? 'bg-primary text-primary-foreground hover:bg-primary-hover' : 'bg-foreground/10 text-foreground-subtle'
            }`}
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {startLabel}
          </Link>
        }
      />

      {error && <div className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger-soft-foreground">{error}</div>}

      <section className="overview-board grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(18rem,0.7fr)]">
        <article className="overview-focus">
          <div className="overview-focus__topline">
            <div className="flex items-center gap-2">
              <span className="overview-live-mark" />
              <span>{latest?.status === 'running' ? '正在运行' : latest ? '最新记录' : '等待检测'}</span>
              {latest && <span className="font-mono text-white/45">/ #{latest.id}</span>}
            </div>
            {latest && <StatusBadge status={latest.status} />}
          </div>

          {latest ? (
            <>
              <div className="overview-focus__identity">
                <h2>{latest.site?.name ?? `站点 #${latest.siteId}`}</h2>
                <p>{displayUrl(latest.site?.url ?? '')}</p>
                <span className="overview-focus__rule">规则集 · {latest.ruleSet?.name ?? `#${latest.ruleSetId}`}</span>
              </div>

              {latest.status === 'running' && latest.progress && (
                <div className="overview-focus__progress">
                  <div className="mb-2 flex items-center justify-between gap-3 text-xs text-white/65">
                    <span className="truncate">{latest.progress.ruleName || latest.progress.phaseName || '正在执行检测'}</span>
                    <span className="shrink-0 font-mono tabular-nums">{latest.progress.done}/{latest.progress.total}</span>
                  </div>
                  <TaskProgressBar progress={latest.progress} />
                </div>
              )}

              <div className="overview-focus__metrics" aria-label="本次检测结果">
                <div><span>通过</span><strong>{latest.passCount}</strong></div>
                <div><span>失败</span><strong className={latest.failCount > 0 ? 'text-red-300' : ''}>{latest.failCount}</strong></div>
                <div><span>待验收</span><strong>{latest.verifyCount ?? 0}</strong></div>
                <div><span>开始时间</span><strong className="overview-focus__time">{fmtTime(latest.startedAt)}</strong></div>
              </div>

              <div className="overview-focus__actions">
                <Link href={`/runs/${latest.id}`} className="overview-focus__primary">
                  查看检测证据 <ArrowRight className="h-4 w-4" />
                </Link>
                {latest.status === 'success' && (
                  <Link href={`/reports/${latest.id}`} className="overview-focus__secondary">打开交付报告</Link>
                )}
              </div>
            </>
          ) : (
            <div className="overview-focus__empty">
              <div className="overview-focus__empty-mark"><ShieldCheck className="h-5 w-5" /></div>
              <h2>{loading ? '正在读取检测记录' : '质检台就绪，等待首个任务'}</h2>
              <p>{loading ? '站点、规则和历史检测将显示在这里。' : '选择站点与规则集后，检测结果会在这里汇总并留下证据。'}</p>
              {!loading && <Link href={startHref}>{canStart ? '开始第一次检测' : startLabel} <ArrowRight className="h-4 w-4" /></Link>}
            </div>
          )}
        </article>

        <aside className="overview-scope">
          <div className="overview-scope__heading">
            <span>检测覆盖</span>
            {running > 0 && <span className="overview-scope__running"><i /> {running} 项运行中</span>}
          </div>
          <div className="overview-scope__list">
            <Link href="/sites" className="overview-scope__item">
              <span className="overview-scope__index">01</span><Globe />
              <span className="overview-scope__copy"><strong>站点</strong><small>被纳入检查的线上资产</small></span>
              <b>{loading ? '—' : sites.length}</b>
            </Link>
            <Link href="/rules" className="overview-scope__item">
              <span className="overview-scope__index">02</span><ListChecks />
              <span className="overview-scope__copy"><strong>规则集</strong><small>本次检测采用的标准</small></span>
              <b>{loading ? '—' : ruleSets.length}</b>
            </Link>
            <div className="overview-scope__item overview-scope__item--static">
              <span className="overview-scope__index">03</span><Activity />
              <span className="overview-scope__copy"><strong>检查项</strong><small>当前规则集覆盖的条目</small></span>
              <b>{loading ? '—' : ruleCount}</b>
            </div>
          </div>
          <div className="overview-scope__foot">
            <span>留存检测记录</span>
            <Link href="/runs">{loading ? '—' : `${total} 次`} <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
        </aside>
      </section>

      <section className="overview-ledger" aria-labelledby="recent-runs-title">
        <div className="overview-ledger__heading">
          <div>
            <span className="eyebrow">检测轨迹 / 最近 6 次</span>
            <h2 id="recent-runs-title">执行记录</h2>
          </div>
          <Link href="/runs">完整记录 <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>

        {loading ? (
          <div className="overview-ledger__placeholder">正在读取检测记录…</div>
        ) : tasks.length === 0 ? (
          <Empty
            icon={<ShieldCheck className="h-6 w-6" />}
            title="暂无检测轨迹"
            description="第一次检测完成后，状态与结果会按时间顺序显示在这里。"
          />
        ) : (
          <div className="overview-ledger__rows">
            {tasks.map((task, index) => (
              <Link key={task.id} href={`/runs/${task.id}`} className="overview-ledger__row group">
                <span className="overview-ledger__index">{String(index + 1).padStart(2, '0')}</span>
                <span className={`overview-ledger__state overview-ledger__state--${task.status}`} />
                <span className="overview-ledger__site">
                  <strong>{task.site?.name ?? `站点 #${task.siteId}`}</strong>
                  <small>{task.ruleSet?.name ?? `规则 #${task.ruleSetId}`}</small>
                </span>
                <StatusBadge status={task.status} />
                <span className="overview-ledger__counts"><b>{task.passCount}</b> 通过 <i /> <b className={task.failCount > 0 ? 'text-danger' : ''}>{task.failCount}</b> 失败</span>
                <time>{fmtTime(task.startedAt)}</time>
                <ArrowRight className="overview-ledger__arrow" />
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
