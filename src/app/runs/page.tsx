'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, Play, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react'
import { Button, Card, Dialog, Empty, PageHeader, Select, Spinner, StatusBadge } from '@/components/ui'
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

export default function RunsPage() {
  const confirm = useConfirm()
  const router = useRouter()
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
    // 默认选中最近添加的站点（与列表顺序一致）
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
      if (body.id) router.push(`/runs/${body.id}`)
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
    <div className="space-y-7">
      <PageHeader
        eyebrow="检测 / 任务记录"
        title="检测"
        description="选择站点与规则分组，运行真实浏览器检测。每次结果都会保留，便于复核和生成报告。"
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={load} aria-label="刷新">
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button onClick={openStart} disabled={!canStart}>
              <Play className="h-4 w-4 fill-current" /> 开始检测
            </Button>
          </>
        }
      />

      {error && <div className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger-soft-foreground">{error}</div>}

      {!canStart && (
        <Card className="px-4 py-3 text-sm text-foreground-muted">
          需要至少一个站点和一套规则。
          {sites.length === 0 && <Link href="/sites" className="ml-2 font-medium text-primary hover:underline">添加站点</Link>}
          {ruleSets.length === 0 && <Link href="/rules" className="ml-2 font-medium text-primary hover:underline">配置规则</Link>}
        </Card>
      )}

      <section className="run-command" aria-label="检测队列状态">
        <div className="run-command__lead">
          <div className="run-command__signal">
            <span className={running > 0 ? 'run-command__lamp is-running' : 'run-command__lamp'} />
            <span>{running > 0 ? '检测进行中' : '检测队列空闲'}</span>
          </div>
          <div className="run-command__count"><strong>{running}</strong><span>个任务正在运行</span></div>
          <p>{running > 0 ? '任务会在后台继续执行，完成后可进入记录复核结果。' : '选择站点与规则集，启动一次新的交付检查。'}</p>
        </div>
        <div className="run-command__facts">
          <div><span>累计任务</span><strong>{total}</strong></div>
          <Link href="/sites"><span>检测站点</span><strong>{sites.length}<small> 管理 →</small></strong></Link>
          <Link href="/rules"><span>规则分组</span><strong>{ruleSets.length}<small> 配置 →</small></strong></Link>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="eyebrow mb-2">全部记录</div>
            <h2 className="text-xl font-extrabold tracking-tight">检测记录</h2>
          </div>
          <span className="text-xs text-foreground-subtle">共 {total} 次</span>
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
          <div className="run-table" role="table" aria-label="检测任务记录">
            <div className="run-table__head" role="row">
              <span role="columnheader">检测对象</span>
              <span role="columnheader">状态</span>
              <span role="columnheader">检查结果</span>
              <span role="columnheader">开始时间</span>
              <span role="columnheader" aria-label="操作" />
            </div>
            <div className="run-table__body">
              {tasks.map((task) => (
                <div key={task.id} className="run-table__row group" role="row">
                  <Link href={`/runs/${task.id}`} className="run-table__subject" role="cell">
                    <span className="run-table__subject-mark" />
                    <span className="min-w-0">
                      <strong>{task.site?.name ?? `站点 #${task.siteId}`}</strong>
                      <small>{displayUrl(task.site?.url ?? '')}</small>
                      <em>{task.ruleSet?.name ?? `规则 #${task.ruleSetId}`}</em>
                      {task.status === 'running' && task.progress && <TaskProgressBar progress={task.progress} compact />}
                    </span>
                  </Link>
                  <span className="run-table__status" role="cell"><StatusBadge status={task.status} /></span>
                  <span className="run-table__result" role="cell">
                    <b>{task.passCount}</b><small>通过</small>
                    <i />
                    <b className={task.failCount > 0 ? 'text-danger' : ''}>{task.failCount}</b><small>失败</small>
                  </span>
                  <time className="run-table__time" role="cell">{fmtTime(task.startedAt)}</time>
                  <span className="run-table__action" role="cell">
                    {task.status !== 'running' && (
                      <button
                        type="button"
                        onClick={() => deleteTask(task)}
                        aria-label={`删除 ${task.site?.name ?? `任务 #${task.id}`}`}
                        className="rounded-md p-2 text-foreground-subtle opacity-0 transition-opacity hover:bg-danger-soft hover:text-danger focus-visible:opacity-100 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs text-foreground-subtle">第 {page} / {totalPages} 页</span>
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
