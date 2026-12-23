import { NextResponse } from 'next/server'
import { listSites, listSitesPage, createSite } from '@/lib/store'
import { initData } from '@/lib/init'

export async function GET(request: Request) {
  await initData()
  const url = new URL(request.url)
  const pageParam = url.searchParams.get('page')
  // 不带 page 时保持原样返回全量数组（站点下拉框等直接使用）
  if (!pageParam) {
    return NextResponse.json(await listSites())
  }
  const page = Math.max(1, Number(pageParam) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize')) || 10))
  const { items, total } = await listSitesPage(page, pageSize)
  return NextResponse.json({ items, total, page, pageSize })
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  if (!body?.name || !body?.url) {
    return NextResponse.json({ error: '名称和 URL 为必填项' }, { status: 400 })
  }
  try {
    // createSite 会拒绝本机 / 内网 / 云元数据地址
    const site = await createSite({ name: String(body.name), url: String(body.url), remark: body.remark ? String(body.remark) : undefined })
    return NextResponse.json(site, { status: 201 })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
