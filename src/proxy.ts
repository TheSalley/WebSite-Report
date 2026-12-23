import { NextResponse, type NextRequest } from 'next/server'
import { isAuthConfigured, verifyAuthorization } from '@/lib/auth'

/**
 * 统一访问控制。
 *
 * 这次入侵的根因之一就是全部接口零鉴权：任何能访问端口的人都能改报告设置、
 * 读任意文件。现在除静态资源外，页面与 /api 全部要求 Basic 凭据；
 * 未配置凭据时直接拒绝（fail-closed），不再默认放行。
 *
 * 这里刻意不做任何「本机 / 内网来源放行」：Host 头与 X-Forwarded-For 都由
 * 客户端或反向代理决定，Nginx 默认还会把 Host 改写成 $proxy_host（通常是
 * 127.0.0.1），据此判断来源等于开一个可绕过的后门。本地开发同样通过
 * .env.local 配置凭据。
 *
 * 选用 proxy（Node.js 运行时）而非 middleware（Edge）：Edge 会在构建时把
 * process.env 内联进产物，凭据既无法运行时更新，也会被固化进构建缓存。
 */

/** 无需登录的静态资源（页面与接口一律需要凭据） */
const PUBLIC_PATHS = new Set(['/logo.svg', '/favicon.ico', '/icon.png', '/puffle.html'])
const PUBLIC_PREFIXES = ['/_next/', '/fonts/', '/atelier/']

function isPublic(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true
  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))
}

function harden(response: NextResponse): NextResponse {
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'SAMEORIGIN')
  response.headers.set('Referrer-Policy', 'same-origin')
  return response
}

function deny(message: string, status: number, extra: Record<string, string> = {}): NextResponse {
  return new NextResponse(message, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extra
    }
  })
}

export function proxy(request: NextRequest) {
  return handle(request)
}

async function handle(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl
  if (isPublic(pathname)) return harden(NextResponse.next())

  if (!isAuthConfigured()) {
    return deny(
      '访问控制未配置：请在项目根目录的 .env.production（本地开发用 .env.local）设置 WSR_AUTH_USER 与 WSR_AUTH_PASSWORD（至少 8 位）或 WSR_AUTH_PASSWORD_HASH，然后重启服务。',
      503
    )
  }

  if (await verifyAuthorization(request.headers.get('authorization'))) {
    return harden(NextResponse.next())
  }

  return deny('需要登录', 401, {
    'WWW-Authenticate': 'Basic realm="WebSite Report", charset="UTF-8"'
  })
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)']
}
