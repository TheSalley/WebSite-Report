import { NextResponse } from 'next/server'
import { updateNote, updateDeliverable, updateResultStatus, updateResultHidden } from '@/lib/task-service'
import type { CheckStatus } from '@/lib/types'

const ALLOWED_STATUS: CheckStatus[] = ['pass', 'warn', 'fail', 'skip', 'verify']

export async function PUT(request: Request, ctx: { params: Promise<{ id: string; resultId: string }> }) {
  const { id, resultId } = await ctx.params
  const body = await request.json().catch(() => null)
  const status = body?.status
  try {
    if (body?.hidden !== undefined) {
      await updateResultHidden(Number(resultId), Boolean(body.hidden))
    }
    if (status) {
      if (!ALLOWED_STATUS.includes(status)) {
        return NextResponse.json({ error: '无效的状态值' }, { status: 400 })
      }
      await updateResultStatus(Number(resultId), status as CheckStatus)
    } else if (body?.hidden === undefined && body?.deliverable !== undefined) {
      await updateDeliverable(Number(resultId), String(body.deliverable ?? ''))
    } else if (body?.hidden === undefined && body?.note !== undefined) {
      await updateNote(Number(resultId), String(body?.note ?? ''))
    }
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error(`[results] 更新结果失败 task=${id} result=${resultId}`, e)
    return NextResponse.json({ error: '结果更新失败，请确认数据库已完成升级' }, { status: 500 })
  }
}


