/**
 * 访问控制：配置读取与凭据校验。
 *
 * 运行在 proxy（Node.js 运行时），只用 Web Crypto 以便在两种运行时都可用。
 *
 * 配置方式（.env.local / 系统环境变量）：
 * - WSR_AUTH_USER            用户名，默认 admin
 * - WSR_AUTH_PASSWORD        明文口令（至少 5 位）
 * - WSR_AUTH_PASSWORD_HASH   口令的 SHA-256 十六进制摘要（推荐，避免明文入环境）
 *
 * 未配置凭据时一律拒绝（fail-closed），任何来源（含本机、含反向代理）都要凭据。
 */

/**
 * 口令长度下限。
 *
 * 5 位是「够短好用」与「基本强度」的折中：Basic Auth 没有失败锁定，
 * 位数越少越容易被离线/在线爆破。若沿用短口令，请务必同时在 Nginx
 * 限制来源 IP，或改用 WSR_AUTH_PASSWORD_HASH + 更长口令。
 */
const MIN_PASSWORD_LENGTH = 5

function env(name: string): string {
  return (process.env[name] ?? '').trim()
}

export function authUser(): string {
  return env('WSR_AUTH_USER') || 'admin'
}

export function authPasswordHash(): string {
  return env('WSR_AUTH_PASSWORD_HASH').toLowerCase()
}

export function authPassword(): string {
  return env('WSR_AUTH_PASSWORD')
}

/** 是否已配置可用的登录凭据 */
export function isAuthConfigured(): boolean {
  if (authPasswordHash().length === 64) return true
  return authPassword().length >= MIN_PASSWORD_LENGTH
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

/** 定长比较，避免按字符提前返回带来的时序侧信道 */
function timingSafeEqualText(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** 校验 Authorization: Basic 头 */
export async function verifyAuthorization(header: string | null): Promise<boolean> {
  if (!header) return false
  const match = /^Basic\s+(.+)$/i.exec(header.trim())
  if (!match) return false

  let decoded = ''
  try {
    decoded = atob(match[1])
  } catch {
    return false
  }
  const separator = decoded.indexOf(':')
  if (separator < 0) return false

  const user = decoded.slice(0, separator)
  const password = decoded.slice(separator + 1)
  if (!timingSafeEqualText(user, authUser())) return false

  const expectedHash = authPasswordHash()
  if (expectedHash.length === 64) {
    return timingSafeEqualText(await sha256Hex(password), expectedHash)
  }
  const plain = authPassword()
  if (!plain) return false
  return timingSafeEqualText(password, plain)
}
