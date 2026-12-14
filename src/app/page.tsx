'use client'

import * as React from 'react'
import Link from 'next/link'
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

function ResultCounts({ task }: { task: OverviewTask | null }) {
  return (
    <span className="overview-mobile-counts" aria-hidden="true">
      <span>{task?.passCount ?? '—'} 通过</span>
      <span>{task?.warnCount ?? '—'} 提醒</span>
      <span>{task?.verifyCount ?? '—'} 待验收</span>
      <span>{task?.failCount ?? '—'} 失败</span>
    </span>
  )
}

export default function OverviewPage() {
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

  React.useEffect(() => {
    void load()
  }, [load])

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
  const canStart = sites.length > 0 && ruleSets.length > 0
  const startHref = sites.length === 0 ? '/sites' : ruleSets.length === 0 ? '/rules' : '/runs'
  const startLabel = sites.length === 0 ? '添加站点' : ruleSets.length === 0 ? '配置规则' : '开始检测'
  const ruleCount = ruleSets.reduce((sum, set) => sum + (set.ruleCount ?? 0), 0)

  return (
    <div className="app-page app-page--overview overview-page">
      <header className="overview-intro" aria-labelledby="overview-title">
        <div className="overview-intro-copy">
          <div className="overview-kicker"><span className="overview-kicker-mark" aria-hidden="true" />网站质量工作台</div>
          <h1 id="overview-title">让每个站点，<span>一目了然。</span></h1>
          <p>在同一处查看站点状态、检测进度与需要处理的问题。</p>
        </div>
        <div className="overview-intro-actions">
          <span className="overview-live-pill"><i aria-hidden="true" />{loading ? '正在同步状态' : running > 0 ? `${running} 项检测运行中` : '工作台已就绪'}</span>
          <Link className="overview-run-button" href={startHref}>
            {startLabel}<ArrowUpRight aria-hidden="true" />
          </Link>
        </div>
      </header>

      <section className="overview-readout" aria-label="工作台关键数据">
        <div className="overview-metric overview-metric--focus">
          <span><CircleAlert aria-hidden="true" />需要关注</span>
          <strong>{loading ? '—' : needsReview.toLocaleString('zh-CN')}</strong>
          <small>{needsReview > 0 ? '个站点有提醒或失败项' : '当前没有待处理站点'}</small>
        </div>
        <div className="overview-metric overview-metric--sites">
          <span><Globe aria-hidden="true" />监测站点</span>
          <strong>{loading ? '—' : sites.length.toLocaleString('zh-CN')}</strong>
          <small>已登记目标</small>
        </div>
        <div className="overview-metric overview-metric--runs">
          <span><Activity aria-hidden="true" />检测记录</span>
          <strong>{loading ? '—' : totalRuns.toLocaleString('zh-CN')}</strong>
          <small>累计运行次数</small>
        </div>
        <div className="overview-metric overview-metric--rules">
          <span><ListChecks aria-hidden="true" />启用规则</span>
          <strong>{loading ? '—' : ruleCount.toLocaleString('zh-CN')}</strong>
          <small>{ruleSets.length} 个规则分组</small>
        </div>
      </section>

      {error && <div className="overview-error" role="alert">{error}</div>}

      {!loading && !canStart && (
        <section className="overview-setup" aria-label="开始前的设置">
          <div>
            <p className="overview-setup-title">{sites.length === 0 ? '先添加要检测的站点' : '先配置检测规则'}</p>
            <p className="overview-setup-copy">
              {sites.length === 0 ? '登记站点后，工作台会显示每个站点最近一次检测状态。' : '规则组定义检测范围，完成后即可开始检测。'}
            </p>
          </div>
          <Link href={startHref}>{sites.length === 0 ? '管理站点' : '配置规则'}<ArrowUpRight aria-hidden="true" /></Link>
        </section>
      )}

      <div className="overview-layout">
        <section className="overview-panorama" aria-labelledby="overview-sites-title">
          <header className="overview-panorama-header">
            <div>
              <p className="overview-section-kicker">MONITORING</p>
              <h2 id="overview-sites-title">监测站点</h2>
            </div>
            <div className="overview-panorama-meta">
              <span>{loading ? '正在读取…' : `${sites.length} 个目标`}</span>
              <span className="overview-legend"><i aria-hidden="true" />异常优先</span>
            </div>
          </header>

          <div className="overview-table" role="table" aria-label="各站点最近一次检测状态">
            <div className="overview-column-head" role="row">
              <span role="columnheader">检测目标</span>
              <span role="columnheader">最近状态</span>
              <span role="columnheader">通过</span>
              <span role="columnheader">提醒</span>
              <span role="columnheader">待验收</span>
              <span role="columnheader">失败</span>
              <span role="columnheader">最近运行</span>
              <span role="columnheader" aria-label="打开记录" />
            </div>
            <div role="rowgroup">
              {loading ? Array.from({ length: 5 }, (_, index) => (
                <div className="overview-site-skeleton" key={index} aria-hidden="true">
                  <span /><span /><span /><span />
                </div>
              )) : siteRows.length === 0 ? (
                <div className="overview-empty">
                  <span className="overview-empty-mark" aria-hidden="true">＋</span>
                  <div>
                    <h3>还没有监测站点</h3>
                    <p>添加站点后，最近一次检测状态会显示在这里。</p>
                  </div>
                  <Link href="/sites">添加站点<ArrowUpRight aria-hidden="true" /></Link>
                </div>
              ) : siteRows.map(({ site, task }) => {
                const signal = signalFor(task)
                const href = task ? `/runs/${task.id}` : '/sites'
                const latestTime = task ? fmtTime(task.finishedAt ?? task.startedAt) : '—'
                return (
                  <Link
                    key={site.id}
                    role="row"
                    href={href}
                    className={`overview-site-row overview-site-row--${signal.tone}`}
                    aria-label={`${site.name}，${signal.label}，${task ? `${task.passCount} 项通过，${task.warnCount} 项提醒，${task.verifyCount ?? 0} 项待验收，${task.failCount} 项失败` : '暂无检测记录'}`}
                  >
                    <span className="overview-site-main" role="cell">
                      <span className={`overview-site-mark overview-site-mark--${signal.tone}`} aria-hidden="true"><i /></span>
                      <span className="overview-site-copy">
                        <span className="overview-site-name">{site.name}</span>
                        <span className="overview-site-url">{displayUrl(site.url)}</span>
                        <ResultCounts task={task} />
                      </span>
                    </span>
                    <span className={`overview-site-state overview-signal--${signal.tone}`} role="cell"><i aria-hidden="true" />{signal.label}</span>
                    <span className="overview-count" role="cell" aria-label="通过">{task?.passCount ?? '—'}</span>
                    <span className="overview-count" role="cell" aria-label="提醒">{task?.warnCount ?? '—'}</span>
                    <span className="overview-count" role="cell" aria-label="待验收">{task?.verifyCount ?? '—'}</span>
                    <span className={`overview-count ${task && task.failCount > 0 ? 'overview-count--fail' : ''}`} role="cell" aria-label="失败">{task?.failCount ?? '—'}</span>
                    <span className="overview-site-time" role="cell">{latestTime}</span>
                    <span className="overview-site-open" role="cell" aria-hidden="true"><ArrowUpRight /></span>
                  </Link>
                )
              })}
            </div>
          </div>

          <footer className="overview-panorama-footer">
            <span>{loading ? '—' : `${totalRuns.toLocaleString('zh-CN')} 条检测记录 · ${ruleCount.toLocaleString('zh-CN')} 条规则`}</span>
            <Link href="/sites">站点管理<ArrowUpRight aria-hidden="true" /></Link>
          </footer>
        </section>

        <aside className="overview-recent" aria-labelledby="overview-recent-title">
          <header className="overview-recent-header">
            <div>
              <p className="overview-section-kicker">LATEST ACTIVITY</p>
              <h2 id="overview-recent-title">最近检测</h2>
            </div>
            <Link href="/runs" aria-label="查看全部检测记录">全部<ArrowUpRight aria-hidden="true" /></Link>
          </header>

          {loading ? (
            <div className="overview-recent-skeleton" aria-hidden="true"><span /><span /><span /><span /></div>
          ) : recentRuns.length === 0 ? (
            <div className="overview-recent-empty">
              <Clock3 aria-hidden="true" />
              <p>这里会显示最近的检测动态。</p>
              <Link href={startHref}>{startLabel}<ArrowUpRight aria-hidden="true" /></Link>
            </div>
          ) : (
            <ol className="overview-timeline">
              {recentRuns.map((task) => {
                const signal = signalFor(task)
                const progress = task.progress ? overallProgress(task.progress) : 0
                const siteName = task.site?.name ?? `站点 #${task.siteId}`
                return (
                  <li className="overview-event" key={task.id}>
                    <Link href={`/runs/${task.id}`} className="overview-event-link">
                      <span className={`overview-event-mark overview-event-mark--${signal.tone}`} aria-hidden="true" />
                      <span className="overview-event-content">
                        <span className="overview-event-topline">
                          <span className="overview-event-site">{siteName}</span>
                          <span className={`overview-event-state overview-signal--${signal.tone}`}>{signal.label}</span>
                        </span>
                        <span className="overview-event-time">{fmtTime(task.startedAt)}</span>
                        <span className="overview-event-counts">{task.passCount} 通过 · {task.warnCount} 提醒 · {task.verifyCount ?? 0} 待验收 · {task.failCount} 失败</span>
                        {(task.status === 'running' || task.status === 'pending') && task.progress && (
                          <span className="overview-progress-wrap">
                            <span className="overview-progress-label">
                              <span>{task.progress.queued ? '排队中' : task.progress.phaseName ?? '检测中'}</span>
                              <span>{task.progress.queued || task.progress.total === 0 ? '准备中' : `${progress}%`}</span>
                            </span>
                            <span className="overview-progress-track" role="progressbar" aria-label={`${siteName} 检测进度`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={task.progress.queued || task.progress.total === 0 ? undefined : progress}>
                              <span style={{ width: `${progress}%` }} />
                            </span>
                          </span>
                        )}
                      </span>
                    </Link>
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
