import { NextResponse } from 'next/server'
import { getReportSettings, saveReportSettings } from '@/lib/settings'
import type { ReportSettings } from '@/lib/types'

export async function GET() {
  const settings = await getReportSettings()
  return NextResponse.json(settings)
}

export async function PUT(request: Request) {
  const body = (await request.json().catch(() => null)) as Partial<ReportSettings> | null
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: '请求格式错误' }, { status: 400 })
  }
  try {
    // saveReportSettings 内部会拒绝任何非 public 内的 LOGO 路径
    const saved = await saveReportSettings(body)
    return NextResponse.json(saved)
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
