import { getSettings, saveSettings } from './store'
import { DEFAULT_REPORT_SETTINGS, type ReportSettings } from './types'
import { assertLogoSetting, isImageDataUrl, resolvePublicAssetPath } from './logo-path'

/**
 * 判断已存入数据库的 logoPath 是否仍然安全。
 *
 * 修复前攻击者可以直接写 `/root/.ssh/authorized_keys` 这类路径，
 * 因此读取时也要过滤：历史库里的恶意值必须失效，不能只依赖写入校验。
 */
function isSafeStoredLogo(logoPath: string): boolean {
  if (!logoPath) return true
  if (logoPath.startsWith('data:')) return isImageDataUrl(logoPath)
  return resolvePublicAssetPath(logoPath) !== null
}

/** 从 KV 存储读取报告设置（缺省用默认；非法 LOGO 路径按空值处理） */
export async function getReportSettings(): Promise<ReportSettings> {
  const rows = await getSettings()
  const out: Partial<ReportSettings> = {}
  for (const key of Object.keys(DEFAULT_REPORT_SETTINGS) as (keyof ReportSettings)[]) {
    const raw = rows[`report.${key}`]
    if (raw === undefined) continue
    ;(out as Record<string, unknown>)[key] = raw
  }
  if (typeof out.logoPath === 'string' && !isSafeStoredLogo(out.logoPath)) {
    out.logoPath = ''
  }
  return { ...DEFAULT_REPORT_SETTINGS, ...out }
}

/**
 * 保存报告设置。
 *
 * LOGO 只接受两种形式：
 * - base64 图片 data URL（设置页上传本地图片）
 * - 站点 public 目录内的站内路径
 * 其他任何路径（含系统绝对路径、跳出 public 的相对路径）都在这里被拒绝。
 */
export async function saveReportSettings(settings: Partial<ReportSettings>): Promise<ReportSettings> {
  if (settings.logoPath !== undefined) {
    assertLogoSetting(String(settings.logoPath))
  }
  const current = await getReportSettings()
  const merged: ReportSettings = { ...current, ...settings }
  const rows = await getSettings()
  rows['report.companyName'] = merged.companyName
  rows['report.logoPath'] = merged.logoPath
  rows['report.reportTitle'] = merged.reportTitle
  rows['report.footerText'] = merged.footerText
  await saveSettings(rows)
  return merged
}
