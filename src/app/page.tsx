'use client'

import * as React from 'react'
import AtelierShelf, { type ShelfItem } from '@/components/atelier-shelf'
import AtelierFeature from '@/components/atelier-feature'
import OverviewPanel from '@/components/panels/overview-panel'
import RunsPanel from '@/components/panels/runs-panel'
import RunDetailPanel from '@/components/panels/run-detail-panel'
import SitesPanel from '@/components/panels/sites-panel'
import RulesPanel from '@/components/panels/rules-panel'
import ReportSettingsPanel from '@/components/panels/report-settings-panel'
import { fetchJson } from '@/lib/client-fetch'
import type { RuleSet, Site } from '@/lib/types'

type OverviewTask = {
  id: number
  status: string
  passCount: number
  warnCount: number
  failCount: number
  verifyCount?: number
}

type OverviewResponse = {
  sites: Site[]
  latestBySite: Record<string, OverviewTask>
  recentRuns: OverviewTask[]
  totalRuns: number
  running: number
}

/** 舞台卡片上的实时摘要：与各功能面板共用同一批接口。 */
function useShelfStats() {
  const [sites, setSites] = React.useState<Site[]>([])
  const [latestBySite, setLatestBySite] = React.useState<Record<string, OverviewTask>>({})
  const [totalRuns, setTotalRuns] = React.useState(0)
  const [running, setRunning] = React.useState(0)
  const [ruleSets, setRuleSets] = React.useState<RuleSet[]>([])

  const load = React.useCallback(async () => {
    try {
      const [overview, sets] = await Promise.all([
        fetchJson<OverviewResponse>('/api/overview'),
        fetchJson<RuleSet[]>('/api/rulesets')
      ])
      setSites(overview.sites)
      setLatestBySite(overview.latestBySite)
      setTotalRuns(overview.totalRuns)
      setRunning(overview.running)
      setRuleSets(sets)
    } catch {
      /* 静默：舞台仍可导航 */
    }
  }, [])

  React.useEffect(() => {
    void load()
    const timer = window.setInterval(load, 15000)
    return () => window.clearInterval(timer)
  }, [load])

  return { sites, latestBySite, totalRuns, running, ruleSets, reload: load }
}

export default function ShelfPage() {
  const { sites, latestBySite, totalRuns, running, ruleSets } = useShelfStats()

  const tasks = React.useMemo(
    () => sites.map((s) => latestBySite[String(s.id)] ?? null),
    [sites, latestBySite]
  )
  const needsReview = tasks.filter(
    (t) => t && (t.status === 'failed' || t.failCount > 0 || t.warnCount > 0 || (t.verifyCount ?? 0) > 0)
  ).length
  const failedSites = tasks.filter((t) => t && (t.status === 'failed' || t.failCount > 0)).length
  const ruleCount = ruleSets.reduce((sum, set) => sum + (set.ruleCount ?? 0), 0)

  const items: ShelfItem[] = React.useMemo(
    () => [
      {
        key: 'overview',
        eyebrow: 'N°01 · 工作台',
        title: '站点',
        accent: '总览',
        desc: '需要关注的站点、最近检测动态与关键指标，集中在一页看清。',
        rows: [
          { k: '待处理', v: `${needsReview} 个站点` },
          { k: '监测目标', v: `${sites.length} 个` },
          { k: '运行中', v: running > 0 ? `${running} 项` : '无' }
        ],
        amount: String(needsReview),
        unit: 'Needs review',
        action: '展开总览',
        label: '总览',
        meta: `N°01 · ${needsReview} 待处理`
      },
      {
        key: 'runs',
        eyebrow: 'N°02 · 检测台',
        title: '运行',
        accent: '检测',
        desc: '选择站点与规则分组，用真实浏览器跑完整流程，每次结果都留下可回看的证据。',
        rows: [
          { k: '累计', v: `${totalRuns} 次检测` },
          { k: '运行中', v: running > 0 ? `${running} 项` : '空闲' },
          { k: '失败项', v: `${failedSites} 个站点` }
        ],
        amount: String(totalRuns),
        unit: 'Total runs',
        action: '打开检测台',
        label: '检测',
        meta: `N°02 · ${totalRuns} 次记录`
      },
      {
        key: 'sites',
        eyebrow: 'N°03 · 目标库',
        title: '监测',
        accent: '站点',
        desc: '集中维护需要检测的网站，支持手动录入，也可以一次粘贴整份网址清单。',
        rows: [
          { k: '已登记', v: `${sites.length} 个站点` },
          { k: '有异常', v: `${failedSites} 个` },
          { k: '待处理', v: `${needsReview} 个` }
        ],
        amount: String(sites.length),
        unit: 'Sites',
        action: '管理站点',
        label: '站点',
        meta: `N°03 · ${sites.length} 个目标`
      },
      {
        key: 'rules',
        eyebrow: 'N°04 · 规则库',
        title: '检测',
        accent: '规则',
        desc: '用规则分组定义每次检测的范围。放入分组即启用，移除即停用，分组也是报告章节顺序的依据。',
        rows: [
          { k: '规则总数', v: `${ruleCount} 条` },
          { k: '分组', v: `${ruleSets.length} 个` },
          { k: '启用中', v: `${ruleSets.length} 组` }
        ],
        amount: String(ruleCount),
        unit: 'Rules',
        action: '配置规则',
        label: '规则',
        meta: `N°04 · ${ruleCount} 条规则`
      },
      {
        key: 'reports',
        eyebrow: 'N°05 · 报告',
        title: '报告',
        accent: '设置',
        desc: '配置报告封面、署名与导出选项，检测完成后即可生成可交付的 PDF。',
        rows: [
          { k: '报告来源', v: `${totalRuns} 次检测` },
          { k: '规则章节', v: `${ruleSets.length} 个分组` },
          { k: '导出格式', v: 'PDF' }
        ],
        amount: String(ruleSets.length),
        unit: 'Chapters',
        action: '打开设置',
        label: '报告',
        meta: 'N°05 · 导出设置'
      }
    ],
    [needsReview, sites.length, running, totalRuns, failedSites, ruleCount, ruleSets.length]
  )

  const [feature, setFeature] = React.useState<string | null>(null)
  const [taskId, setTaskId] = React.useState<number | null>(null)

  const openFeature = React.useCallback((key: string) => {
    setTaskId(null)
    setFeature(key)
  }, [])

  const closeFeature = React.useCallback(() => {
    setTaskId(null)
    setFeature(null)
  }, [])

  const openTask = React.useCallback((id: number | null) => {
    setTaskId(id)
    setFeature('runs')
  }, [])

  const panelBody = React.useMemo(() => {
    if (!feature) return null
    if (feature === 'runs' && taskId !== null) {
      return <RunDetailPanel taskId={taskId} onBack={() => setTaskId(null)} />
    }
    switch (feature) {
      case 'overview':
        return (
          <OverviewPanel
            onOpenTask={openTask}
            onGoSites={() => openFeature('sites')}
            onGoRules={() => openFeature('rules')}
            onGoRuns={() => openFeature('runs')}
          />
        )
      case 'runs':
        return (
          <RunsPanel
            onOpenTask={openTask}
            onGoSites={() => openFeature('sites')}
            onGoRules={() => openFeature('rules')}
          />
        )
      case 'sites':
        return <SitesPanel />
      case 'rules':
        return <RulesPanel />
      case 'reports':
        return <ReportSettingsPanel />
      default:
        return null
    }
  }, [feature, taskId, openFeature, openTask])

  return (
    <>
      <AtelierShelf
        items={items}
        activeFeature={feature}
        onOpenFeature={openFeature}
        onCloseFeature={closeFeature}
      />
      <AtelierFeature items={items} feature={feature} onClose={closeFeature}>
        {panelBody}
      </AtelierFeature>
    </>
  )
}
