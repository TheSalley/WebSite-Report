'use client'

import * as React from 'react'
import { Activity, ArrowUpRight, CircleAlert, Clock3, Globe, ListChecks } from 'lucide-react'
import { fetchJson, friendlyError } from '@/lib/client-fetch'
import { displayUrl } from '@/lib/display'
import { fmtTime, type TaskRow } from '@/lib/runs-view'
import { overallProgress } from '@/components/task-progress'
import type { RuleSet, Site } from '@/lib/types'

type OverviewTask = Pick<
  TaskRow,
  'id' | 'siteId' | 'status' | 'passCount' | 'warnCount' | 'failCount' | 'skipCount' | 'verifyCount' | 'startedAt' | 'finishedAt' | 'progress'
> & { site: Site | null }

type OverviewResponse = {
  sites: Site[]
  latestBySite: Record<string, OverviewTask>
  recentRuns: OverviewTask[]
  totalRuns: number
  running: number
}

type SiteSignal = {
  label: string
  tone: 'attention' | 'running' | 'warning' | 'stopped' | 'complete' | 'empty'
}

function signalFor(task: OverviewTask | null): SiteSignal {
  if (!task) return { label: '尚无检测记录', tone: 'empty' }
  if (task.status === 'pending') return { label: '排队中', tone: 'running' }
  if (task.status === 'running') return { label: '检测中', tone: 'running' }
  if (task.status === 'failed') return { label: '任务异常', tone: 'attention' }
  if (task.failCount > 0) return { label: `${task.failCount} 项失败`, tone: 'attention' }
  if ((task.verifyCount ?? 0) > 0) return { label: `${task.verifyCount} 项待验收`, tone: 'warning' }
  if (task.warnCount > 0) return { label: `${task.warnCount} 项提醒`, tone: 'warning' }
  if (task.status === 'stopped') return { label: '检测已停止', tone: 'stopped' }
  return { label: '最近检测已完成', tone: 'complete' }
}

function sitePriority(task: OverviewTask | null): number {
  if (!task) return 5
  if (task.status === 'failed' || task.failCount > 0) return 0
  if (task.status === 'pending' || task.status === 'running') return 1
  if (task.warnCount > 0 || (task.verifyCount ?? 0) > 0) return 2
  if (task.status === 'stopped') return 3
  return 4
}

export default function OverviewPanel({
  onOpenTask,
  onGoSites,
  onGoRules,
  onGoRuns
}: {
  onOpenTask: (taskId: number) => void
  onGoSites: () => void
  onGoRules: () => void
  onGoRuns: () => void
}) {
  const [sites, setSites] = React.useState<Site[]>([])
  const [latestBySite, setLatestBySite] = React.useState<Record<string, OverviewTask>>({})
  const [recentRuns, setRecentRuns] = React.useState<OverviewTask[]>([])
  const [totalRuns, setTotalRuns] = React.useState(0)
  const [running, setRunning] = React.useState(0)
  const [ruleSets, setRuleSets] = React.useState<RuleSet[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState('')

  const load = React.useCallback(async () => {
    try {
      const [overview, sets] = await Promise.all([
        fetchJson<OverviewResponse>('/api/overview'),
        fetchJson<RuleSet[]>('/api/rulesets')
      ])
      setSites(overview.sites)
      setLatestBySite(overview.latestBySite)
      setRecentRuns(overview.recentRuns)
      setTotalRuns(overview.totalRuns)
      setRunning(overview.running)
      setRuleSets(sets)
      setError('')
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => { void load() }, [load])

  React.useEffect(() => {
    if (running === 0) return
    const timer = window.setInterval(() => void load(), 4000)
    return () => window.clearInterval(timer)
  }, [load, running])

  const siteRows = [...sites]
    .map((site) => ({ site, task: latestBySite[String(site.id)] ?? null }))
    .sort((left, right) => sitePriority(left.task) - sitePriority(right.task))
  const needsReview = siteRows.filter(({ task }) => task && (
    task.status === 'failed' || task.failCount > 0 || task.warnCount > 0 || (task.verifyCount ?? 0) > 0
  )).length
  const ruleCount = ruleSets.reduce((sum, set) => sum + (set.ruleCount ?? 0), 0)
  const canStart = sites.length > 0 && ruleSets.length > 0
  const goSetup = () => (sites.length === 0 ? onGoSites() : onGoRules())

  return (
    <div className="space-y-6">
      <div className="atelier-toolbar">
        <p className="atelier-toolbar-note">
          {loading ? '正在同步状态' : running > 0 ? `${running} 项检测运行中` : '工作台已就绪'}
        </p>
        <div className="atelier-toolbar-actions">
          <button type="button" className="atelier-ghost-btn" onClick={canStart ? onGoRuns : goSetup}>
            {canStart ? '开始检测' : sites.length === 0 ? '添加站点' : '配置规则'}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {error && <div className="atelier-alert atelier-alert--danger">{error}</div>}

      <section className="atelier-stats">
        <div className="atelier-stat atelier-stat--accent">
          <div className="atelier-stat-key"><span><CircleAlert className="h-3 w-3" />需要关注</span></div>
          <div className="atelier-stat-value">
            <span className="atelier-num">{loading ? '—' : needsReview}</span>
            <span className="atelier-stat-unit">{needsReview > 0 ? '有提醒或失败' : '无待处理'}</span>
          </div>
        </div>
        <div className="atelier-stat">
          <div className="atelier-stat-key"><span><Globe className="h-3 w-3" />监测站点</span></div>
          <div className="atelier-stat-value">
            <span className="atelier-num">{loading ? '—' : sites.length}</span>
            <button type="button" className="atelier-stat-link" onClick={onGoSites}>管理</button>
          </div>
        </div>
        <div className="atelier-stat">
          <div className="atelier-stat-key"><span><Activity className="h-3 w-3" />检测记录</span></div>
          <div className="atelier-stat-value">
            <span className="atelier-num">{loading ? '—' : totalRuns}</span>
            <button type="button" className="atelier-stat-link" onClick={onGoRuns}>查看</button>
          </div>
        </div>
        <div className="atelier-stat">
          <div className="atelier-stat-key"><span><ListChecks className="h-3 w-3" />启用规则</span></div>
          <div className="atelier-stat-value">
            <span className="atelier-num">{loading ? '—' : ruleCount}</span>
            <button type="button" className="atelier-stat-link" onClick={onGoRules}>{ruleSets.length} 组</button>
          </div>
        </div>
      </section>

      {!loading && !canStart && (
        <div className="atelier-setup">
          <div>
            <p className="atelier-setup-title">{sites.length === 0 ? '先添加要检测的站点' : '先配置检测规则'}</p>
            <p className="atelier-setup-copy">
              {sites.length === 0 ? '登记站点后，这里会显示每个站点最近一次检测状态。' : '规则组定义检测范围，完成后即可开始检测。'}
            </p>
          </div>
          <button type="button" className="atelier-ghost-btn" onClick={goSetup}>
            {sites.length === 0 ? '管理站点' : '配置规则'}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="atelier-split">
        <section className="space-y-3">
          <div className="atelier-section-head">
            <div>
              <div className="atelier-kicker">Monitoring</div>
              <h2 className="atelier-h2">监测站点</h2>
            </div>
            <span className="atelier-section-meta">{loading ? '正在读取…' : `${sites.length} 个目标`}</span>
          </div>

          {loading ? (
            <div className="atelier-list">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="atelier-list-row atelier-skeleton" aria-hidden="true"><span /><span /><span /></div>
              ))}
            </div>
          ) : siteRows.length === 0 ? (
            <div className="atelier-empty">
              <span className="atelier-empty-mark" aria-hidden="true">＋</span>
              <div>
                <h3>还没有监测站点</h3>
                <p>添加站点后，最近一次检测状态会显示在这里。</p>
              </div>
              <button type="button" className="atelier-ghost-btn" onClick={onGoSites}>添加站点</button>
            </div>
          ) : (
            <div className="atelier-list">
              {siteRows.map(({ site, task }) => {
                const signal = signalFor(task)
                const latestTime = task ? fmtTime(task.finishedAt ?? task.startedAt) : '—'
                return (
                  <button
                    key={site.id}
                    type="button"
                    onClick={() => (task ? onOpenTask(task.id) : onGoSites())}
                    className={`atelier-list-row atelier-site-row atelier-tone--${signal.tone}`}
                    aria-label={`${site.name}，${signal.label}`}
                  >
                    <span className="atelier-list-main">
                      <span className={`atelier-mark atelier-mark--${signal.tone}`} aria-hidden="true"><i /></span>
                      <span className="min-w-0">
                        <span className="atelier-row-title">{site.name}</span>
                        <span className="atelier-row-sub">{displayUrl(site.url)}</span>
                      </span>
                    </span>
                    <span className={`atelier-state atelier-tone--${signal.tone}`}><i aria-hidden="true" />{signal.label}</span>
                    <span className="atelier-counts">
                      <span><b>{task?.passCount ?? '—'}</b> 通过</span>
                      <span><b>{task?.warnCount ?? '—'}</b> 提醒</span>
                      <span><b>{task?.verifyCount ?? '—'}</b> 待验收</span>
                      <span><b className={task && task.failCount > 0 ? 'text-danger' : ''}>{task?.failCount ?? '—'}</b> 失败</span>
                    </span>
                    <span className="atelier-row-date">{latestTime}</span>
                    <ArrowUpRight className="atelier-row-arrow" aria-hidden="true" />
                  </button>
                )
              })}
            </div>
          )}
        </section>

        <aside className="space-y-3">
          <div className="atelier-section-head">
            <div>
              <div className="atelier-kicker">Latest activity</div>
              <h2 className="atelier-h2">最近检测</h2>
            </div>
            <button type="button" className="atelier-stat-link" onClick={onGoRuns}>全部</button>
          </div>

          {loading ? (
            <div className="atelier-list atelier-skeleton-list" aria-hidden="true"><span /><span /><span /></div>
          ) : recentRuns.length === 0 ? (
            <div className="atelier-empty atelier-empty--column">
              <Clock3 className="h-5 w-5" aria-hidden="true" />
              <p>这里会显示最近的检测动态。</p>
              <button type="button" className="atelier-ghost-btn" onClick={canStart ? onGoRuns : goSetup}>
                {canStart ? '开始检测' : sites.length === 0 ? '添加站点' : '配置规则'}
              </button>
            </div>
          ) : (
            <ol className="atelier-timeline">
              {recentRuns.map((task) => {
                const signal = signalFor(task)
                const progress = task.progress ? overallProgress(task.progress) : 0
                const siteName = task.site?.name ?? `站点 #${task.siteId}`
                return (
                  <li key={task.id} className="atelier-event">
                    <button type="button" onClick={() => onOpenTask(task.id)} className="atelier-event-btn">
                      <span className={`atelier-event-mark atelier-tone--${signal.tone}`} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="atelier-event-top">
                          <span className="atelier-row-title">{siteName}</span>
                          <span className={`atelier-state atelier-tone--${signal.tone}`}>{signal.label}</span>
                        </span>
                        <span className="atelier-row-date block">{fmtTime(task.startedAt)}</span>
                        <span className="atelier-event-counts">
                          {task.passCount} 通过 · {task.warnCount} 提醒 · {task.verifyCount ?? 0} 待验收 · {task.failCount} 失败
                        </span>
                        {(task.status === 'running' || task.status === 'pending') && task.progress && (
                          <span className="mt-1.5 block">
                            <span className="atelier-progress-label">
                              <span>{task.progress.queued ? '排队中' : task.progress.phaseName ?? '检测中'}</span>
                              <span>{task.progress.queued || task.progress.total === 0 ? '准备中' : `${progress}%`}</span>
                            </span>
                            <span className="atelier-progress-track" role="progressbar" aria-label={`${siteName} 检测进度`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={task.progress.queued || task.progress.total === 0 ? undefined : progress}>
                              <span style={{ width: `${progress}%` }} />
                            </span>
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          )}
        </aside>
      </div>
    </div>
  )
}
