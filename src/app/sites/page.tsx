'use client'

import * as React from 'react'
import { ChevronLeft, ChevronRight, ExternalLink, Globe, Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { Button, Card, Dialog, Empty, Input, Label, PageHeader, Select, Spinner, Textarea } from '@/components/ui'
import { useConfirm } from '@/components/confirm'
import type { Site } from '@/lib/types'
import { fetchJson, friendlyError } from '@/lib/client-fetch'
import { displayUrl } from '@/lib/display'

type SiteListResponse = {
  items: Site[]
  total: number
  page: number
  pageSize: number
}

export default function SitesPage() {
  const confirm = useConfirm()
  const [sites, setSites] = React.useState<Site[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(10)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState('')
  const [editOpen, setEditOpen] = React.useState(false)
  const [importOpen, setImportOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Site | null>(null)
  const [form, setForm] = React.useState({ name: '', url: '', remark: '' })
  const [importText, setImportText] = React.useState('')
  const [saving, setSaving] = React.useState(false)
  const [notice, setNotice] = React.useState('')

  const load = React.useCallback(async () => {
    try {
      const data = await fetchJson<SiteListResponse>(`/api/sites?page=${page}&pageSize=${pageSize}`)
      setSites(data.items)
      setTotal(data.total)
      // 删除末页最后一条后自动回退一页，避免停在空页
      if (data.items.length === 0 && data.total > 0 && page > 1) {
        setPage((p) => Math.max(1, p - 1))
        return
      }
      setError('')
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setLoading(false)
    }
  }, [page, pageSize])

  React.useEffect(() => { void load() }, [load])

  const openCreate = () => {
    setEditing(null)
    setForm({ name: '', url: '', remark: '' })
    setEditOpen(true)
  }

  const openEdit = (site: Site) => {
    setEditing(site)
    setForm({ name: site.name, url: site.url, remark: site.remark })
    setEditOpen(true)
  }

  const save = async () => {
    if (!form.name.trim() || !form.url.trim()) {
      setError('名称和 URL 为必填项')
      return
    }
    setSaving(true)
    try {
      const url = editing ? `/api/sites/${editing.id}` : '/api/sites'
      const res = await fetch(url, {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? '保存失败')
      setEditOpen(false)
      setError('')
      // 新建的站点排在第一页最前面，编辑则停留在当前页
      if (editing) await load()
      else if (page === 1) await load()
      else setPage(1)
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (site: Site) => {
    const ok = await confirm({
      title: '删除站点',
      description: `确认删除「${site.name}」？此操作不可撤销。`,
      confirmText: '删除'
    })
    if (!ok) return
    try {
      await fetch(`/api/sites/${site.id}`, { method: 'DELETE' })
      await load()
    } catch (e) {
      setError(friendlyError(e))
    }
  }

  const doImport = async () => {
    const urls = importText.split('\n').map((item) => item.trim()).filter(Boolean)
    if (urls.length === 0) return
    setSaving(true)
    try {
      const res = await fetch('/api/sites/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls })
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error ?? '导入失败')
      setImportText('')
      setImportOpen(false)
      setNotice(`导入完成：新增 ${body.created ?? 0} 个，跳过 ${body.skipped ?? 0} 个`)
      if (page === 1) await load()
      else setPage(1)
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setSaving(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="资产 / 站点清单"
        title="站点"
        description="维护需要检测的网站，可逐条录入，也可粘贴多条网址批量导入。"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="h-3.5 w-3.5" /> 批量导入
            </Button>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> 新建站点
            </Button>
          </>
        }
      />

      {error && <div className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger-soft-foreground">{error}</div>}
      {notice && <div className="rounded-lg bg-success-soft px-4 py-3 text-sm text-success-soft-foreground">{notice}</div>}

      {loading ? (
        <Card className="flex justify-center py-16"><Spinner /></Card>
      ) : sites.length === 0 ? (
        <Empty
          icon={<Globe className="h-7 w-7" />}
          title={total > 0 ? '当前页没有站点' : '还没有站点'}
          description={total > 0 ? '请返回上一页查看。' : '新建一个站点，或批量导入网址清单。'}
        />
      ) : (
        <div className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="eyebrow mb-2">资产登记 / 目标站点</div>
              <h2 className="text-xl font-extrabold tracking-tight">检测对象</h2>
            </div>
            <span className="font-mono text-xs tabular-nums text-foreground-subtle">{String(total).padStart(2, '0')} 个对象</span>
          </div>
          <div className="site-directory" role="table" aria-label="检测对象清单">
            <div className="site-directory__head" role="row">
              <span role="columnheader">编号</span>
              <span role="columnheader">站点</span>
              <span role="columnheader">目标地址</span>
              <span role="columnheader">登记日期</span>
              <span role="columnheader" aria-label="操作" />
            </div>
            <div className="site-directory__body">
              {sites.map((site) => (
                <div key={site.id} className="site-directory__row group" role="row">
                  <span className="site-directory__index" role="cell">S-{String(site.id).padStart(3, '0')}</span>
                  <div className="site-directory__identity" role="cell">
                    <span className="site-directory__monogram">{site.name.trim().slice(0, 1) || '站'}</span>
                    <span className="min-w-0"><strong>{site.name}</strong><small>{site.remark || '常规检测对象'}</small></span>
                  </div>
                  <a href={site.url} target="_blank" rel="noreferrer" className="site-directory__url" role="cell" title={site.url}>
                    <span>{displayUrl(site.url)}</span><ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                  <time className="site-directory__date" role="cell">{new Date(site.createdAt).toLocaleDateString('zh-CN')}</time>
                  <div className="site-directory__actions" role="cell">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(site)} aria-label={`编辑 ${site.name}`}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => remove(site)} aria-label={`删除 ${site.name}`}>
                      <Trash2 className="h-3.5 w-3.5 text-danger opacity-60 group-hover:opacity-100" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-foreground-subtle">共 {total} 个站点 · 第 {page} / {totalPages} 页</span>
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
        </div>
      )}

      <Dialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title={editing ? '编辑站点' : '新建站点'}
        footer={
          <>
            <Button variant="outline" onClick={() => setEditOpen(false)}>取消</Button>
            <Button onClick={save} disabled={saving}>{saving && <Spinner />} 保存</Button>
          </>
        }
      >
        <div className="space-y-4">
          <label className="block space-y-1.5">
            <Label>站点名称</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="例如：公司官网" autoFocus />
          </label>
          <label className="block space-y-1.5">
            <Label>URL</Label>
            <Input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://example.com" />
            <span className="block text-xs text-foreground-subtle">未填写协议时自动补全为 https://</span>
          </label>
          <label className="block space-y-1.5">
            <Label>备注</Label>
            <Textarea value={form.remark} onChange={(e) => setForm({ ...form, remark: e.target.value })} rows={3} placeholder="可选" />
          </label>
        </div>
      </Dialog>

      <Dialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="批量导入站点"
        footer={
          <>
            <Button variant="outline" onClick={() => setImportOpen(false)}>取消</Button>
            <Button onClick={doImport} disabled={saving}>{saving && <Spinner />} 导入</Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-foreground-muted">每行一个 URL，名称自动取主机名，重复地址会跳过。</p>
          <Textarea rows={8} value={importText} onChange={(e) => setImportText(e.target.value)} placeholder={'https://example.com\nhttps://example.org'} />
        </div>
      </Dialog>
    </div>
  )
}
