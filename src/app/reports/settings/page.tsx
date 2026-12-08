'use client'

import * as React from 'react'
import { ImageIcon, Save, Trash2 } from 'lucide-react'
import { Button, Input, Label, PageHeader } from '@/components/ui'
import type { ReportSettings } from '@/lib/types'
import { friendlyError } from '@/lib/client-fetch'

export default function ReportSettingsPage() {
  const [settings, setSettings] = React.useState<ReportSettings | null>(null)
  const [saved, setSaved] = React.useState(false)
  const [error, setError] = React.useState('')
  const [saving, setSaving] = React.useState(false)
  const logoRef = React.useRef<HTMLInputElement | null>(null)

  React.useEffect(() => {
    fetch('/api/settings')
      .then((res) => res.json())
      .then(setSettings)
      .catch((e) => setError(friendlyError(e)))
  }, [])

  const save = async () => {
    if (!settings) return
    setSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      })
      if (!res.ok) throw new Error('保存失败')
      setSettings(await res.json())
      setSaved(true)
      setError('')
      window.setTimeout(() => setSaved(false), 2000)
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setSaving(false)
    }
  }

  const onLogoFile = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => setSettings((current) => current ? { ...current, logoPath: String(reader.result) } : current)
    reader.readAsDataURL(file)
  }

  if (!settings) {
    return <div className="py-24 text-center text-sm text-foreground-subtle">加载中…</div>
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="交付 / 报告规范"
        title="报告模板"
        description="配置报告抬头与品牌资产，右侧预览会同步反映当前设置。"
        actions={<Button onClick={save} disabled={saving}><Save className="h-4 w-4" /> {saving ? '保存中…' : '保存'}</Button>}
      />

      {error && <div className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger-soft-foreground">{error}</div>}
      {saved && <div className="text-sm font-medium text-success">设置已保存</div>}

      <div className="report-settings-layout">
        <section className="report-proof" aria-label="报告封面预览">
          <div className="report-proof__label"><span>封面预览</span><span>PDF / A4</span></div>
          <div className="report-proof__sheet">
            <div className="report-proof__brand">
              {settings.logoPath ? <img src={settings.logoPath} alt="" /> : <span><ImageIcon /></span>}
              <strong>{settings.companyName || '公司名称'}</strong>
            </div>
            <div className="report-proof__rule" />
            <div className="report-proof__title">
              <small>WEBSITE QUALITY REPORT</small>
              <h2>{settings.reportTitle || '网站检测报告'}</h2>
              <p>站点交付质量检测与证据记录</p>
            </div>
            <div className="report-proof__fields">
              <div><span>检测对象</span><i /></div>
              <div><span>检测批次</span><i /></div>
              <div><span>报告日期</span><i /></div>
            </div>
            <div className="report-proof__footer"><span>{settings.footerText || '页脚说明'}</span><b>易海创腾</b></div>
          </div>
          <p className="report-proof__note">此处展示封面排版预览；检测对象和批次信息由具体报告填入。</p>
        </section>

        <section className="report-settings-form" aria-label="报告模板设置">
          <div className="report-settings-form__heading">
            <span>模板字段 / 01—03</span>
            <h2>品牌信息</h2>
          </div>
          <div className="report-settings-form__fields">
            <label className="block space-y-1.5">
              <Label>公司名称</Label>
              <Input value={settings.companyName} onChange={(e) => setSettings({ ...settings, companyName: e.target.value })} placeholder="显示在报告封面" />
            </label>
            <label className="block space-y-1.5">
              <Label>报告标题</Label>
              <Input value={settings.reportTitle} onChange={(e) => setSettings({ ...settings, reportTitle: e.target.value })} />
            </label>
            <label className="block space-y-1.5">
              <Label>页脚文本</Label>
              <Input value={settings.footerText} onChange={(e) => setSettings({ ...settings, footerText: e.target.value })} />
            </label>
          </div>

          <div className="report-settings-form__logo">
            <div>
              <h3>报告标志</h3>
              <p>建议使用透明背景的 PNG、JPG 或 SVG，文件小于 200KB。</p>
            </div>
            <div className="report-settings-form__logo-control">
              {settings.logoPath ? (
                <img src={settings.logoPath} alt="公司 LOGO" />
              ) : (
                <span><ImageIcon /></span>
              )}
              <Button variant="outline" size="sm" onClick={() => logoRef.current?.click()}>
                <ImageIcon className="h-3.5 w-3.5" /> 选择图片
              </Button>
              {settings.logoPath && (
                <Button variant="ghost" size="sm" onClick={() => setSettings({ ...settings, logoPath: '' })}>
                  <Trash2 className="h-3.5 w-3.5 text-danger" /> 清除
                </Button>
              )}
            </div>
            <input
              ref={logoRef}
              type="file"
              accept="image/png,image/jpeg,image/svg+xml"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) onLogoFile(file)
                e.target.value = ''
              }}
            />
          </div>
          <p className="mt-5 text-[11px] leading-5 text-foreground-subtle">报告字体优先使用 PingFang SC，缺失时回退到系统中文无衬线字体。</p>
        </section>
      </div>
    </div>
  )
}
