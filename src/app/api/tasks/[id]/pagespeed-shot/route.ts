import { NextResponse } from 'next/server'
import { mkdir, writeFile } from 'fs/promises'
import { join } from 'path'
import { DATA_DIR, getTask } from '@/lib/store'
import { MAX_IMAGE_BYTES, sniffImageMime } from '@/lib/logo-path'

/** 替换任务的 PageSpeed 截图（移动端/桌面端），覆盖保存为 pagespeed-{strategy}.png */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params

  // id 来自 URL：必须先转成整数并确认任务存在，否则会被拼进磁盘路径
  const taskId = Number(id)
  if (!Number.isInteger(taskId) || taskId <= 0) {
    return NextResponse.json({ error: '任务 ID 非法' }, { status: 400 })
  }
  const task = await getTask(taskId)
  if (!task) return NextResponse.json({ error: '任务不存在' }, { status: 404 })

  const form = await request.formData().catch(() => null)
  if (!form) return NextResponse.json({ error: '请求格式错误' }, { status: 400 })

  const strategy = String(form.get('strategy') ?? '')
  if (strategy !== 'mobile' && strategy !== 'desktop') {
    return NextResponse.json({ error: 'strategy 必须是 mobile 或 desktop' }, { status: 400 })
  }

  const file = form.get('file')
  if (!file || typeof file === 'string' || !(file instanceof File)) {
    return NextResponse.json({ error: '缺少截图文件' }, { status: 400 })
  }

  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: '图片需大于 0 且不超过 2MB' }, { status: 413 })
  }

  const buf = Buffer.from(await file.arrayBuffer())
  // 声明类型可伪造，按文件头复核真实类型
  if (!sniffImageMime(buf)) {
    return NextResponse.json({ error: '仅支持 PNG/JPG/WebP/GIF 图片' }, { status: 400 })
  }

  const dir = join(DATA_DIR, 'screenshots', 'task-' + taskId)
  await mkdir(dir, { recursive: true })
  const target = join(dir, 'pagespeed-' + strategy + '.png')
  await writeFile(target, buf)

  return NextResponse.json({ ok: true, url: `/api/screenshots/task-${taskId}/pagespeed-${strategy}.png` })
}
