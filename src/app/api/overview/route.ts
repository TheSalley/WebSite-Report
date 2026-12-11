import { NextResponse } from 'next/server'
import { initData } from '@/lib/init'
import { countRunningTasks, listLatestTasksBySite, listSites, listTasksPage } from '@/lib/store'
import { getRunningState } from '@/lib/task-service'

export async function GET() {
  await initData()

  const [sites, latestTasks, recentPage, running] = await Promise.all([
    listSites(),
    listLatestTasksBySite(),
    listTasksPage(1, 5),
    countRunningTasks()
  ])
  const sitesById = new Map(sites.map((site) => [site.id, site] as const))

  const serializeTask = (task: (typeof latestTasks)[number]) => {
    const state = getRunningState(task.id)
    return {
      id: task.id,
      siteId: task.siteId,
      status: task.status,
      passCount: task.passCount,
      warnCount: task.warnCount,
      failCount: task.failCount,
      skipCount: task.skipCount,
      verifyCount: task.verifyCount,
      startedAt: task.startedAt,
      finishedAt: task.finishedAt,
      site: sitesById.get(task.siteId) ?? null,
      progress: state
        ? {
            done: state.done,
            total: state.total,
            ruleKey: state.currentRuleKey,
            ruleName: state.currentRuleName,
            status: state.lastStatus,
            phase: state.phase,
            phaseName: state.phaseName,
            phaseIndex: state.phaseIndex,
            phaseCount: state.phaseCount,
            phaseList: state.phaseList,
            queued: state.queued
          }
        : null
    }
  }

  const latestBySite = Object.fromEntries(latestTasks.map((task) => [String(task.siteId), serializeTask(task)]))
  const recentRuns = recentPage.items.map(serializeTask)

  return NextResponse.json({
    sites,
    latestBySite,
    recentRuns,
    totalRuns: recentPage.total,
    running
  })
}
