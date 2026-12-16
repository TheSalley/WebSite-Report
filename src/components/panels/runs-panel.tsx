'use client'

import * as React from 'react'
import { ChevronLeft, ChevronRight, Play, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react'
import { Button, Card, Dialog, Empty, Select, Spinner, StatusBadge } from '@/components/ui'
import { useConfirm } from '@/components/confirm'
import { TaskProgressBar } from '@/components/task-progress'
import { SitePicker } from '@/components/site-picker'
import type { RuleSet, Site } from '@/lib/types'
import type { TaskRow } from '@/lib/runs-view'
import { fmtTime } from '@/lib/runs-view'
import { displayUrl } from '@/lib/display'
import { fetchJson, friendlyError } from '@/lib/client-fetch'

type TaskListResponse = {
  items: TaskRow[]
  total: number
  page: number
  pageSize: number
  running: number
}

export default function RunsPanel({
  onOpenTask,
  onGoSites,
  onGoRules
}: {
  onOpenTask: (taskId: number) => void
  onGoSites: () => void
  onGoRules: () => void
}) {
  const confirm = useConfirm()
  const [tasks, setTasks] = React.useState<TaskRow[]>([])
  const [sites, setSites] = React.useState<Site[]>([])
  const [ruleSets, setRuleSets] = React.useState<RuleSet[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState('')
  const [total, setTotal] = React.useState(0)
  const [running, setRunning] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(10)
  const [startOpen, setStartOpen] = React.useState(false)
  const [siteId, setSiteId] = React.useState('')
  const [ruleSetId, setRuleSetId] = React.useState('')
  const [starting, setStarting] = React.useState(false)
  const runningRef = React.useRef(0)

  const load = React.useCallback(async () => {
    try {
      const [taskData, siteData, setData] = await Promise.all([
        fetchJson<TaskListResponse>(`/api/tasks?page=${page}&pageSize=${pageSize}`),
        fetchJson<Site[]>('/api/sites'),
        fetchJson<RuleSet[]>('/api/rulesets')
      ])
      setTasks(taskData.items)
      setTotal(taskData.total)
      setRunning(taskData.running)
      runningRef.current = taskData.running
      setSites(siteData)
      setRuleSets(setData)
      setError('')
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize])

  React.useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const tick = async () => {
      await load()
      if (!stopped && runningRef.current > 0) timer = setTimeout(tick, 3000)
    }
    void tick()
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
    }
  }, [load])

  const openStart = () => {
    const newest = sites.reduce<Site | null>((best, s) => (!best || s.id > best.id ? s : best), null)
    setSiteId(newest ? String(newest.id) : '')
    setRuleSetId(ruleSets[0] ? String(ruleSets[0].id) : '')
    setStartOpen(true)
  }

  const startRun = async () => {
    setStarting(true)
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siteId: Number(siteId), ruleSetId: Number(ruleSetId) })
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? '启动失败')
      setStartOpen(false)
      runningRef.current += 1
      await load()
      if (body.id) onOpenTask(Number(body.id))
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setStarting(false)
    }
  }

  const deleteTask = async (task: TaskRow) => {
    const ok = await confirm({
      title: '删除检测记录',
      description: `确认删除「${task.site?.name ?? `任务 #${task.id}`}」这次检测？全部结果与截图都会清除。`,
      confirmText: '删除'
    })
    if (!ok) return
    try {
      const res = await fetch(`/api/tasks/${task.id}`, { method: 'DELETE' })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? '删除失败')
      }
      if (tasks.length === 1 && page > 1) setPage((p) => p - 1)
      else await load()
    } catch (e) {
      setError(friendlyError(e))
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const canStart = sites.length > 0 && ruleSets.length > 0

  return (
    <div className="space-y-6">
      <div className="atelier-toolbar">
        <p className="atelier-toolbar-note">共 {total} 次检测 · {running > 0 ? `${running} 项运行中` : '队列空闲'}</p>
        <div className="atelier-toolbar-actions">
          <Button variant="ghost" size="sm" onClick={load} aria-label="刷新">
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button onClick={openStart} disabled={!canStart}>
            <Play className="h-4 w-4 fill-current" /> 开始检测
          </Button>
        </div>
      </div>

      {error && <div className="atelier-alert atelier-alert--danger">{error}</div>}

      {!canStart && (
        <Card className="px-4 py-3 text-sm text-foreground-muted">
          需要至少一个站点和一套规则。
          {sites.length === 0 && <button type="button" onClick={onGoSites} className="ml-2 font-medium text-primary hover:underline">添加站点</button>}
          {ruleSets.length === 0 && <button type="button" onClick={onGoRules} className="ml-2 font-medium text-primary hover:underline">配置规则</button>}
        </Card>
      )}

      <section className="atelier-stats">
        <div className="atelier-stat atelier-stat--accent">
          <div className="atelier-stat-key"><span>Live queue</span><span className="atelier-dot" /></div>
          <div className="atelier-stat-value">
            <span className="atelier-num">{running}</span>
            <span className="atelier-stat-unit">运行中</span>
          </div>
        </div>
        <div className="atelier-stat">
          <div className="atelier-stat-key"><span>All runs</span></div>
          <div className="atelier-stat-value">
            <span className="atelier-num">{total}</span>
            <span className="atelier-stat-unit">次检测</span>
          </div>
        </div>
        <div className="atelier-stat">
          <div className="atelier-stat-key"><span>Sites</span></div>
          <div className="atelier-stat-value">
            <span className="atelier-num">{sites.length}</span>
            <button type="button" onClick={onGoSites} className="atelier-stat-link">管理</button>
          </div>
        </div>
        <div className="atelier-stat">
          <div className="atelier-stat-key"><span>Rule sets</span></div>
          <div className="atelier-stat-value">
            <span className="atelier-num">{ruleSets.length}</span>
            <button type="button" onClick={onGoRules} className="atelier-stat-link">配置</button>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <div className="atelier-section-head">
          <div>
            <div className="atelier-kicker">History</div>
            <h2 className="atelier-h2">检测记录</h2>
          </div>
          <span className="atelier-section-meta">共 {total} 次</span>
        </div>

        {loading ? (
          <Card className="flex justify-center py-16"><Spinner /></Card>
        ) : tasks.length === 0 ? (
          <Empty
            icon={<ShieldCheck className="h-7 w-7" />}
            title="还没有检测记录"
            description={canStart ? '点击「开始检测」选择站点和规则。' : '先添加站点并配置规则。'}
          />
        ) : (
          <div className="atelier-list">
            {tasks.map((task) => (
              <div key={task.id} className="atelier-list-row group">
                <button type="button" onClick={() => onOpenTask(task.id)} className="atelier-list-main min-w-0 text-left">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="atelier-row-title">{task.site?.name ?? `站点 #${task.siteId}`}</span>
                    <StatusBadge status={task.status} />
                    <span className="atelier-chip">{task.ruleSet?.name ?? `规则 #${task.ruleSetId}`}</span>
                  </div>
                  <div className="atelier-row-sub mt-1">{displayUrl(task.site?.url ?? '')}</div>
                  {task.status === 'running' && task.progress && (
                    <div className="mt-2 max-w-md">
                      <TaskProgressBar progress={task.progress} compact />
                    </div>
                  )}
                </button>
                <div className="atelier-row-actions">
                  <div className="flex items-center gap-2 text-xs">
                    {task.status === 'success' || task.status === 'failed' || task.status === 'stopped' ? (
                      <>
                        <span className="atelier-pill atelier-pill--pass">通过 {task.passCount}</span>
                        <span className="atelier-pill atelier-pill--fail">失败 {task.failCount}</span>
                      </>
                    ) : (
                      <span className="flex items-center gap-1.5 text-foreground-subtle"><Spinner className="h-3 w-3" /> 处理中</span>
                    )}
                  </div>
                  <span className="atelier-row-date">{fmtTime(task.startedAt)}</span>
                  {task.status !== 'running' && (
                    <button
                      type="button"
                      onClick={() => deleteTask(task)}
                      aria-label={`删除 ${task.site?.name ?? `任务 #${task.id}`}`}
                      className="atelier-icon-btn group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="atelier-pager">
            <span>第 {page} / {totalPages} 页</span>
            <div className="flex items-center gap-2">
              <Select
                value={String(pageSize)}
                onChange={(value) => { setPageSize(Number(value)); setPage(1) }}
                options={[10, 20, 50].map((n) => ({ value: String(n), label: `${n} / 页` }))}
                className="h-8 text-xs"
              />
              <Button variant="outline" size="sm" onClick={() => setPage((p) => p - 1)} disabled={page <= 1} aria-label="上一页">
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => setPage((p) => p + 1)} disabled={page >= totalPages} aria-label="下一页">
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </section>

      <Dialog
        open={startOpen}
        onClose={() => setStartOpen(false)}
        title="开始检测"
        footer={
          <>
            <Button variant="outline" onClick={() => setStartOpen(false)}>取消</Button>
            <Button onClick={startRun} disabled={starting || !siteId || !ruleSetId}>
              {starting && <Spinner />} 开始检测
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <span className="block text-sm font-medium">站点</span>
            <SitePicker sites={sites} value={siteId} onChange={setSiteId} autoFocus />
          </div>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">规则分组</span>
            <Select
              value={ruleSetId}
              onChange={setRuleSetId}
              options={ruleSets.map((set) => ({ value: String(set.id), label: `${set.name}（${set.ruleCount ?? 0} 条）` }))}
              className="w-full"
            />
          </label>
          <p className="text-xs leading-5 text-foreground-subtle">检测在后台运行，完成后可查看结果并生成报告。通常需要 30 秒到 2 分钟。</p>
        </div>
      </Dialog>
    </div>
  )
}
