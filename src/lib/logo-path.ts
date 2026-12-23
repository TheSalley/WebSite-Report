import { normalize, resolve, sep } from 'node:path'

/** 图片类配置（报告 LOGO、上传截图）的体积上限 */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024

/** 只认 base64 编码的位图/矢量图片 data URL */
const IMAGE_DATA_URL = /^data:image\/(?:png|jpe?g|gif|webp|svg\+xml);base64,[a-z0-9+/=]+$/i

export function isImageDataUrl(value: string): boolean {
  if (value.length > Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 64) return false
  return IMAGE_DATA_URL.test(value)
}

/**
 * 把站内绝对路径解析成 public 目录下的真实路径。
 *
 * 安全约束（对应历史任意文件读取漏洞）：
 * - 只接受以 / 开头的站内路径，绝对系统路径（/root/...、/var/www/...）一律拒绝
 * - 空字节、以及任何解析后跳出 public 目录的写法都返回 null
 */
export function resolvePublicAssetPath(publicPath: string): string | null {
  if (!publicPath.startsWith('/')) return null
  if (publicPath.includes('\0')) return null
  const root = resolve(process.cwd(), 'public')
  const full = normalize(resolve(root, `.${publicPath}`))
  if (full === root) return null
  if (!full.startsWith(root + sep)) return null
  return full
}

/** 校验准备写入数据库的 LOGO 配置，非法值直接抛错（由接口转成 400） */
export function assertLogoSetting(logoPath: string): void {
  if (!logoPath) return
  if (logoPath.startsWith('data:')) {
    if (!isImageDataUrl(logoPath)) {
      throw new Error('LOGO 只能是 2MB 以内的 PNG/JPG/GIF/WebP/SVG 图片')
    }
    return
  }
  if (!resolvePublicAssetPath(logoPath)) {
    throw new Error('LOGO 路径非法：只能使用站点 public 目录内的图片，或上传本地图片')
  }
}

/**
 * 按文件头判断图片真实类型。
 * 用于「内容复核」：即使路径与 MIME 都合法，非图片内容（配置、密钥、数据库）也不得内嵌。
 */
export function sniffImageMime(buffer: Buffer): string | null {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png'
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg'
  if (buffer.length >= 6) {
    const head6 = buffer.subarray(0, 6).toString('ascii')
    if (head6 === 'GIF87a' || head6 === 'GIF89a') return 'image/gif'
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp'
  }
  const head = buffer.subarray(0, 512).toString('utf8').trimStart().toLowerCase()
  if (head.startsWith('<svg') || head.startsWith('<?xml')) return 'image/svg+xml'
  return null
}
