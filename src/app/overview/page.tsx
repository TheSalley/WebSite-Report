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

/** 0–100 质量分：通过 1、提醒 .6、待验收 .5、失败 0。 */
function scoreFor(task: OverviewTask | null): number | null {
  if (!task) return null
  const total = task.passCount + task.warnCount + (task.verifyCount ?? 0) + task.failCount
  if (total === 0) return null
  const raw = task.passCount + task.warnCount * 0.6 + (task.verifyCount ?? 0) * 0.5
  return Math.round((raw / total) * 100)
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

  /* ── 货架舞台：五个壁龛 + 推镜详情 ── */
  const niches = siteRows.slice(0, 5)
  const [detail, setDetail] = React.useState<number | null>(null)
  const [cam, setCam] = React.useState<{ tx: number; ty: number; s: number } | null>(null)
  const [pulse, setPulse] = React.useState(0)
  const stageRef = React.useRef<HTMLDivElement | null>(null)
  const camRef = React.useRef<HTMLDivElement | null>(null)
  const nicheRefs = React.useRef<Array<HTMLButtonElement | null>>([])

  const measure = React.useCallback((index: number) => {
    const el = nicheRefs.current[index]
    const stage = stageRef.current
    const camEl = camRef.current
    if (!el || !stage || !camEl) return null
    const W = stage.clientWidth
    const H = stage.clientHeight
    // 壁龛相对 .atelier-cam 的未变换坐标
    const origin = camEl.getBoundingClientRect()
    const box = el.getBoundingClientRect()
    const scaleNow = cam ? cam.s : 1
    const x = (box.left - origin.left) / scaleNow
    const y = (box.top - origin.top) / scaleNow
    const w = box.width / scaleNow
    const h = box.height / scaleNow
    if (!w || !h) return null
    const phone = window.matchMedia('(max-width: 820px), (max-aspect-ratio: 4/5)').matches
    const S = phone
      ? Math.min((0.76 * W) / w, (0.42 * H) / h)
      : Math.min((0.44 * W) / w, (0.86 * H) / h)
    const targetX = phone ? 0.5 * W : 0.66 * W
    const targetY = phone ? 0.27 * H : 0.5 * H
    return {
      tx: targetX - (x + w / 2) * S,
      ty: targetY - (y + h / 2) * S,
      s: S
    }
  }, [cam])

  const focusNiche = React.useCallback((index: number) => {
    const next = measure(index)
    if (!next) return
    setCam(next)
    setDetail(index)
  }, [measure])

  const openNiche = React.useCallback((index: number) => {
    setPulse(0)
    focusNiche(index)
  }, [focusNiche])

  const closeShelf = React.useCallback(() => {
    setDetail(null)
    setCam(null)
  }, [])

  const stepNiche = React.useCallback((dir: number) => {
    setDetail((current) => {
      if (current === null) return current
      const next = (current + dir + 5) % 5
      const target = measure(next)
      if (target) setCam(target)
      setPulse((p) => p + 1)
      return next
    })
  }, [measure])

  React.useEffect(() => {
    if (detail === null) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); closeShelf() }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); stepNiche(-1) }
      else if (event.key === 'ArrowRight') { event.preventDefault(); stepNiche(1) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [detail, closeShelf, stepNiche])

  React.useEffect(() => {
    const onResize = () => {
      if (detail === null) return
      const next = measure(detail)
      if (next) setCam(next)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [detail, measure])

  const activeRow = detail !== null ? niches[detail] : null
  const activeTask = activeRow?.task ?? null
  const activeSignal = signalFor(activeTask)
  const activeScore = scoreFor(activeTask)

  return (
    <div className="app-page app-page--overview overview-page">
      <section className={`atelier${detail !== null ? ' is-detail' : ''}`} aria-label="站点货架">
        <div ref={stageRef} className="atelier-stage">
          <div className="atelier-wall" aria-hidden="true" />
          <div className="atelier-floor" aria-hidden="true" />

          <div
            ref={camRef}
            className="atelier-cam"
            style={cam ? { transform: `translate3d(${cam.tx}px, ${cam.ty}px, 0) scale(${cam.s})` } : undefined}
          >
            <div className="atelier-inner">
              <div className={`atelier-row${pulse ? ' is-pulsing' : ''}`} key={`row-${pulse}`}>
                {niches.length === 0 && !loading && (
                  <div className="atelier-empty">
                    <span>还没有监测站点</span>
                    <Link href="/sites">添加第一个站点<ArrowUpRight aria-hidden="true" /></Link>
                  </div>
                )}
                {niches.map(({ site, task }, index) => {
                  const signal = signalFor(task)
                  const score = scoreFor(task)
                  return (
                    <div className={`niche-slot${detail === index ? ' is-active' : ''}`} key={site.id}>
                      <button
                        type="button"
                        ref={(el) => { nicheRefs.current[index] = el }}
                        className={`niche niche--${signal.tone}`}
                        onClick={() => (detail === null ? openNiche(index) : focusNiche(index))}
                        aria-label={`${site.name}，${signal.label}，查看详情`}
                      >
                        <span className="niche-lamp" aria-hidden="true" />
                        <span className="niche-stone" aria-hidden="true" />
                        <span className="niche-glow" aria-hidden="true" />
                        <span className="niche-body">
                          <span className="niche-mark" aria-hidden="true">{site.name.slice(0, 1)}</span>
                          <span className="niche-score">{score === null ? '—' : score}</span>
                          <span className={`niche-state overview-signal--${signal.tone}`}>
                            <i aria-hidden="true" />{signal.label}
                          </span>
                        </span>
                      </button>
                      <div className="niche-label">
                        <span className="niche-name">{site.name}</span>
                        <span className="niche-meta">
                          <span>N°0{index + 1}</span>
                          <span>·</span>
                          <span>{task ? `${task.passCount} 通过` : '暂无记录'}</span>
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="atelier-shade" aria-hidden="true" />

          <div className="atelier-actions">
            <span className="overview-live-pill">
              <i aria-hidden="true" />
              {loading ? '正在同步状态' : running > 0 ? `${running} 项检测运行中` : '工作台已就绪'}
            </span>
            <Link className="overview-run-button" href={startHref}>
              {startLabel}<ArrowUpRight aria-hidden="true" />
            </Link>
          </div>

          <aside className={`atelier-panel${detail !== null ? ' is-on' : ''}`} aria-live="polite">
            <div className="g" style={{ '--i': 0 } as React.CSSProperties}>
              <p className="panel-eyebrow">
                {detail === null ? '' : `N°0${detail + 1} · ${activeSignal.label}`}
              </p>
            </div>
            <div className="g" style={{ '--i': 1 } as React.CSSProperties}>
              <h2 className="panel-name">{activeRow?.site.name ?? ''}</h2>
              <p className="panel-desc">
                {activeRow ? displayUrl(activeRow.site.url) : ''}
                {activeTask ? ` · 最近运行 ${fmtTime(activeTask.finishedAt ?? activeTask.startedAt)}` : ''}
              </p>
            </div>
            <div className="g" style={{ '--i': 2 } as React.CSSProperties}>
              <div className="panel-rows">
                <div className="panel-row"><span className="k">通过</span><span>{activeTask?.passCount ?? '—'}</span></div>
                <div className="panel-row"><span className="k">提醒</span><span>{activeTask?.warnCount ?? '—'}</span></div>
                <div className="panel-row"><span className="k">待验收</span><span>{activeTask?.verifyCount ?? '—'}</span></div>
                <div className="panel-row"><span className="k">失败</span><span>{activeTask?.failCount ?? '—'}</span></div>
              </div>
            </div>
            <div className="g" style={{ '--i': 3 } as React.CSSProperties}>
              <div className="panel-price">
                <span className="amt">{activeScore === null ? '—' : activeScore}</span>
                <span className="unit">质量分 · 满分 100</span>
              </div>
              <Link
                className="panel-add"
                href={activeTask ? `/runs/${activeTask.id}` : '/sites'}
              >
                {activeTask ? '查看检测报告' : '管理站点'}
              </Link>
              <div className="panel-foot">
                <button type="button" className="panel-back" onClick={closeShelf}>
                  <svg viewBox="0 0 12 10" aria-hidden="true">
                    <path d="M5.5 1 1 5l4.5 4M1 5h10" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  返回货架
                </button>
                <div className="panel-nav">
                  <button type="button" className="panel-arrow" aria-label="上一个站点" onClick={() => stepNiche(-1)}>
                    <svg viewBox="0 0 8 12" aria-hidden="true"><path d="M6.5 1 1.5 6l5 5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                  <span className="panel-count">{detail === null ? '01 / 05' : `0${detail + 1} / 0${Math.max(niches.length, 1)}`}</span>
                  <button type="button" className="panel-arrow" aria-label="下一个站点" onClick={() => stepNiche(1)}>
                    <svg viewBox="0 0 8 12" aria-hidden="true"><path d="M1.5 1 6.5 6l-5 5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <div className="atelier-foot">
          <div className="atelier-copy" aria-hidden={detail !== null}>
            <p className="atelier-eyebrow">Website quality · Monitoring desk</p>
            <h1>让每个站点，<em>一目了然。</em></h1>
            <p className="atelier-sub">在同一处查看站点状态、检测进度与需要处理的问题。</p>
            <p className="atelier-touch">触碰壁龛进入详情</p>
          </div>
        </div>
      </section>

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
