'use client'

import * as React from 'react'
import { usePathname } from 'next/navigation'

/** 图版：与 public/puffle.html 使用同一张底图（含运行时眼贴合成）。 */
const PLATE =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261212_185510_d09bc7e5-d285-4112-83dc-a3fbd05602c3.png&w=3504&q=85'
const EYE = '/atelier/eyepatch.png'

/** 五个壁龛在图版中的像素矩形（1440×960 坐标系）。 */
const RECTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [61, 155, 262, 582],
  [347, 155, 553, 582],
  [625, 155, 818, 582],
  [895, 155, 1095, 582],
  [1182, 155, 1383, 582]
]

/** 壁龛标签的锚点（图版百分比）。 */
const LABELS: ReadonlyArray<readonly [number, number]> = [
  [11.2153, 61.5625],
  [31.25, 61.5625],
  [50.1042, 61.5625],
  [69.0972, 61.5625],
  [89.0625, 61.5625]
]

export type ShelfItem = {
  /** 功能标识，用于就地展开对应面板 */
  key: string
  /** 面板上的小号序号标题，如 “N°01 · 站点总览” */
  eyebrow: string
  /** 主标题，拆成正体与斜体两段 */
  title: string
  accent: string
  /** 一句话说明 */
  desc: string
  /** 面板三行键值 */
  rows: ReadonlyArray<{ k: string; v: string }>
  /** 面板左下大数字与单位 */
  amount: string
  unit: string
  /** 主行动按钮文案 */
  action: string
  /** 货架标签 */
  label: string
  meta: string
}

type Cam = { tx: number; ty: number; s: number }

const ZERO: Cam = { tx: 0, ty: 0, s: 1 }

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ')

export default function AtelierShelf({
  items,
  activeFeature,
  onOpenFeature,
  onCloseFeature
}: {
  items: ReadonlyArray<ShelfItem>
  /** 当前展开的功能 key（null 表示在货架上） */
  activeFeature: string | null
  /** 就地展开某个功能 */
  onOpenFeature: (key: string) => void
  /** 关闭功能层并退回货架 */
  onCloseFeature: () => void
}) {

  const pathname = usePathname()
  const rootRef = React.useRef<HTMLDivElement | null>(null)
  const baseRef = React.useRef<HTMLImageElement | null>(null)
  const focusRef = React.useRef<HTMLImageElement | null>(null)
  const cameraRef = React.useRef<HTMLDivElement | null>(null)
  const mcamRef = React.useRef<HTMLDivElement | null>(null)
  const mwallRef = React.useRef<HTMLDivElement | null>(null)
  const shadeRef = React.useRef<HTMLDivElement | null>(null)
  const panelRef = React.useRef<HTMLElement | null>(null)
  const pillRef = React.useRef<HTMLSpanElement | null>(null)
  const bubRef = React.useRef<HTMLSpanElement | null>(null)
  const glowRefs = React.useRef<Array<HTMLDivElement | null>>([])
  const labelRefs = React.useRef<Array<HTMLDivElement | null>>([])
  const tileRefs = React.useRef<Array<HTMLButtonElement | null>>([])
  const mlabelsRefs = React.useRef<Array<HTMLDivElement | null>>([])
  const reflRefs = React.useRef<Array<HTMLDivElement | null>>([])

  const [ready, setReady] = React.useState(false)
  const [zoomed, setZoomed] = React.useState(false)
  const [active, setActive] = React.useState(-1)
  const [bagCount, setBagCount] = React.useState(0)

  const stateRef = React.useRef<'shelf' | 'busy' | 'detail'>('shelf')
  const currentRef = React.useRef(-1)
  const epochRef = React.useRef(0)
  const camRef = React.useRef<Cam>(ZERO)
  const camAnimRef = React.useRef<Animation | null>(null)
  const dimRef = React.useRef<Array<Animation>>([])
  const flyingRef = React.useRef(false)
  const tileGeomRef = React.useRef<Array<{ x: number; y: number; w: number; h: number }>>([])
  const plateURLRef = React.useRef(PLATE)
  const phoneModeRef = React.useRef<boolean | null>(null)

  const reduced = React.useRef(false)
  React.useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    reduced.current = mq.matches
    const on = () => { reduced.current = mq.matches }
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  /* 货架是满屏舞台：进入时锁住文档滚动，离开时还原。 */
  React.useEffect(() => {
    const html = document.documentElement
    const body = document.body
    const prevHtml = html.style.overflow
    const prevBody = body.style.overflow
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    return () => {
      html.style.overflow = prevHtml
      body.style.overflow = prevBody
    }
  }, [])

  const D = React.useCallback((ms: number) => (reduced.current ? 0 : ms), [])
  const sleep = (ms: number) => new Promise<void>((r) => { window.setTimeout(r, ms) })
  const isPhone = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(max-width: 820px), (max-aspect-ratio: 4/5)').matches

  const U = () => Math.max(window.innerWidth / 1440, window.innerHeight / 960)
  const N = () => Math.min(window.innerWidth / 1440, window.innerHeight / 900)
  const FT = () => Math.max((window.innerHeight - 960 * U()) / 2, 110 * N() - 155 * U())
  const FL = () => (window.innerWidth - 1440 * U()) / 2

  const clipFor = (i: number) => {
    const r = RECTS[i]
    return `inset(${((r[1] - 6) / 960) * 100}% ${((1440 - (r[2] + 6)) / 1440) * 100}% ${((960 - (r[3] + 6)) / 960) * 100}% ${((r[0] - 6) / 1440) * 100}%)`
  }

  const frameRectPx = (i: number) => {
    const u = U()
    const r = RECTS[i]
    const fl = FL()
    const ft = FT()
    return { x: fl + r[0] * u, y: ft + r[1] * u, w: (r[2] - r[0]) * u, h: (r[3] - r[1]) * u }
  }

  const targetFromRect = (
    r: { x: number; y: number; w: number; h: number },
    fx: number,
    fy: number,
    cxRatio: number,
    cyRatio: number
  ): Cam => {
    const W = window.innerWidth
    const H = window.innerHeight
    const S = Math.min((fx * W) / r.w, (fy * H) / r.h)
    const centerX = r.x + r.w / 2
    const centerY = r.y + r.h / 2
    if (isPhone()) {
      return { tx: cxRatio * W - S * centerX, ty: cyRatio * H - S * centerY, s: S }
    }
    const ox = FL()
    const oy = FT()
    return {
      tx: cxRatio * W - ox - (centerX - ox) * S,
      ty: cyRatio * H - oy - (centerY - oy) * S,
      s: S
    }
  }

  const targetFor = (i: number): Cam => {
    if (isPhone()) {
      const geom = tileGeomRef.current[i]
      if (!geom) return ZERO
      return targetFromRect(geom, 0.74, 0.5, 0.5, 0.31)
    }
    return targetFromRect(frameRectPx(i), 0.278, 0.9, 0.51, 0.505)
  }

  const camStr = (c: Cam) => `translate(${c.tx}px,${c.ty}px) scale(${c.s})`

  const camAnimate = (to: Cam, dur: number, ease: string) => {
    const el = isPhone() ? mcamRef.current : cameraRef.current
    if (!el) return
    const from = camRef.current
    if (camAnimRef.current) camAnimRef.current.cancel()
    camRef.current = to
    el.style.transform = camStr(to)
    camAnimRef.current = el.animate(
      [{ transform: camStr(from) }, { transform: camStr(to) }],
      { duration: D(dur), easing: ease }
    )
  }

  const dimTargets = (): Element[] => {
    if (isPhone()) {
      const arr: Element[] = []
      if (mwallRef.current) arr.push(mwallRef.current)
      tileRefs.current.forEach((t, i) => {
        if (t && i !== currentRef.current) arr.push(t)
      })
      reflRefs.current.forEach((r) => { if (r) arr.push(r) })
      return arr
    }
    return baseRef.current ? [baseRef.current] : []
  }

  const runDim = (kf: Keyframe[], dur: number) => {
    dimRef.current.forEach((a) => a.cancel())
    dimRef.current = []
    dimTargets().forEach((el) => {
      dimRef.current.push(el.animate(kf, { duration: D(dur), easing: 'ease-in-out', fill: 'forwards' }))
    })
  }
  const dimIn = () =>
    runDim(
      [
        { filter: 'brightness(1) blur(0px)' },
        { filter: 'brightness(.7) blur(5px)', offset: 0.4 },
        { filter: 'brightness(.34) blur(1.6px)' }
      ],
      1400
    )
  const dimOut = () =>
    runDim(
      [
        { filter: 'brightness(.34) blur(1.6px)' },
        { filter: 'brightness(.7) blur(4px)', offset: 0.5 },
        { filter: 'brightness(1) blur(0px)' }
      ],
      1250
    )
  const dimPulse = () =>
    runDim(
      [
        { filter: 'brightness(.34) blur(1.6px)' },
        { filter: 'brightness(.55) blur(5px)', offset: 0.4 },
        { filter: 'brightness(.34) blur(1.6px)' }
      ],
      1400
    )

  const clearDim = () => {
    dimRef.current.forEach((a) => a.cancel())
    dimRef.current = []
    tileRefs.current.forEach((t) => { if (t) t.style.filter = '' })
    reflRefs.current.forEach((r) => { if (r) r.style.filter = '' })
    if (mwallRef.current) mwallRef.current.style.filter = ''
    if (baseRef.current) baseRef.current.style.filter = ''
  }

  const setHover = (k: number) => {
    for (let i = 0; i < items.length; i += 1) {
      const glow = glowRefs.current[i]
      const label = labelRefs.current[i]
      const tile = tileRefs.current[i]
      const mlabel = mlabelsRefs.current[i]
      if (glow) glow.style.opacity = i === k ? '.85' : '0'
      if (label) label.style.opacity = i === k ? '1' : '0'
      if (tile) {
        const g = tile.querySelector<HTMLSpanElement>('.glow')
        if (g) g.style.opacity = i === k ? '.85' : '0'
      }
      if (mlabel) mlabel.style.opacity = i === k ? '1' : '0'
    }
  }

  /** 入场/退场完全由 CSS 的 .panel.on 驱动；这里只切类名，避免内联样式与重渲染互相覆盖。 */
  const staggerPanel = () => {
    panelRef.current?.classList.add('on')
  }

  const fadePanelOut = async () => {
    panelRef.current?.classList.remove('on')
    await sleep(D(200))
  }

  const open = React.useCallback(
    async (i: number) => {
      if (stateRef.current !== 'shelf') return
      stateRef.current = 'busy'
      currentRef.current = i
      setActive(i)
      epochRef.current += 1
      const my = epochRef.current

      setZoomed(true)
      labelRefs.current.forEach((l) => {
        if (!l) return
        l.style.transition = `opacity ${D(300)}ms ease-out`
        l.style.opacity = '0'
      })
      mlabelsRefs.current.forEach((l) => {
        if (!l) return
        l.style.transition = `opacity ${D(300)}ms ease-out`
        l.style.opacity = '0'
      })
      glowRefs.current.forEach((g, n) => {
        if (!g) return
        g.style.transition = `opacity ${D(600)}ms ease-out`
        g.style.opacity = n === i ? '1' : '0'
      })
      tileRefs.current.forEach((t, n) => {
        const g = t?.querySelector<HTMLSpanElement>('.glow')
        if (!g) return
        g.style.transition = `opacity ${D(600)}ms ease-out`
        g.style.opacity = n === i ? '1' : '0'
      })

      if (!isPhone() && focusRef.current) {
        focusRef.current.style.clipPath = clipFor(i)
        focusRef.current.style.transition = `opacity ${D(200)}ms ease-out`
        focusRef.current.style.opacity = '1'
      }
      if (shadeRef.current) {
        shadeRef.current.style.transition = `opacity ${D(1400)}ms ease`
        window.setTimeout(() => {
          if (my === epochRef.current && shadeRef.current) shadeRef.current.style.opacity = '1'
        }, D(200))
      }
      dimIn()
      camAnimate(targetFor(i), 1400, 'cubic-bezier(.55,0,.22,1)')
      await sleep(D(100))
      if (my !== epochRef.current) return
      staggerPanel()
      stateRef.current = 'detail'
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [D]
  )

  const backToShelf = React.useCallback(async () => {
    if (stateRef.current !== 'detail') return
    stateRef.current = 'busy'
    epochRef.current += 1
    const my = epochRef.current
    await fadePanelOut()
    if (my !== epochRef.current) return

    if (shadeRef.current) {
      shadeRef.current.style.transition = `opacity ${D(900)}ms ease`
      shadeRef.current.style.opacity = '0'
    }
    glowRefs.current.forEach((g) => {
      if (!g) return
      g.style.transition = `opacity ${D(900)}ms ease`
      g.style.opacity = '0'
    })
    tileRefs.current.forEach((t) => {
      const g = t?.querySelector<HTMLSpanElement>('.glow')
      if (!g) return
      g.style.transition = `opacity ${D(900)}ms ease`
      g.style.opacity = '0'
    })
    dimOut()
    camAnimate(ZERO, 1250, 'cubic-bezier(.5,0,.3,1)')
    await sleep(D(1250))
    if (my !== epochRef.current) return

    if (!isPhone() && focusRef.current) {
      focusRef.current.style.transition = `opacity ${D(150)}ms ease`
      focusRef.current.style.opacity = '0'
      await sleep(D(150))
      if (my !== epochRef.current) return
    }
    setZoomed(false)
    clearDim()
    stateRef.current = 'shelf'
    currentRef.current = -1
    setActive(-1)
    glowRefs.current.forEach((g) => { if (g) g.style.transition = '' })
    labelRefs.current.forEach((l) => { if (l) l.style.transition = '' })
    tileRefs.current.forEach((t) => {
      const g = t?.querySelector<HTMLSpanElement>('.glow')
      if (g) g.style.transition = ''
    })
    mlabelsRefs.current.forEach((l) => { if (l) l.style.transition = '' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [D])

  const step = React.useCallback(
    async (dir: number) => {
      if (stateRef.current !== 'detail') return
      stateRef.current = 'busy'
      epochRef.current += 1
      const my = epochRef.current
      const next = (currentRef.current + dir + items.length) % items.length
      await fadePanelOut()
      if (my !== epochRef.current) return

      if (!isPhone() && focusRef.current) {
        focusRef.current.style.transition = `opacity ${D(200)}ms ease`
        focusRef.current.style.opacity = '0'
      }
      glowRefs.current.forEach((g, n) => {
        if (!g) return
        g.style.transition = `opacity ${D(1400)}ms ease`
        g.style.opacity = n === next ? '1' : '0'
      })
      tileRefs.current.forEach((t, n) => {
        const g = t?.querySelector<HTMLSpanElement>('.glow')
        if (!g) return
        g.style.transition = `opacity ${D(1400)}ms ease`
        g.style.opacity = n === next ? '1' : '0'
      })
      currentRef.current = next
      setActive(next)
      dimPulse()
      camAnimate(targetFor(next), 1400, 'cubic-bezier(.55,0,.22,1)')
      await sleep(D(1400))
      if (my !== epochRef.current) return

      if (!isPhone() && focusRef.current) {
        focusRef.current.style.clipPath = clipFor(next)
        focusRef.current.style.transition = `opacity ${D(200)}ms ease`
        focusRef.current.style.opacity = '1'
        await sleep(D(200))
        if (my !== epochRef.current) return
      }
      staggerPanel()
      stateRef.current = 'detail'
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [D, items.length]
  )

  const plushSquare = () => {
    const i = currentRef.current
    const r = RECTS[i]
    const cam = camRef.current
    const rw = r[2] - r[0]
    const rh = r[3] - r[1]
    const x0 = r[0] + 0.06 * rw
    const x1 = r[0] + 0.94 * rw
    const y0 = r[1] + 0.5 * rh
    const y1 = r[1] + 0.98 * rh
    let s0: number, s1: number, t0: number, t1: number
    if (isPhone()) {
      const g = tileGeomRef.current[i]
      const ks = g.w / (rw + 44)
      s0 = cam.tx + cam.s * (g.x + (x0 - (r[0] - 22)) * ks)
      s1 = cam.tx + cam.s * (g.x + (x1 - (r[0] - 22)) * ks)
      t0 = cam.ty + cam.s * (g.y + (y0 - (r[1] - 22)) * ks)
      t1 = cam.ty + cam.s * (g.y + (y1 - (r[1] - 22)) * ks)
    } else {
      const u = U()
      const fl = FL()
      const ft = FT()
      s0 = fl + cam.tx + x0 * u * cam.s
      s1 = fl + cam.tx + x1 * u * cam.s
      t0 = ft + cam.ty + y0 * u * cam.s
      t1 = ft + cam.ty + y1 * u * cam.s
    }
    const w = s1 - s0
    const h = t1 - t0
    const side = Math.min(w, h)
    const centerX = (s0 + s1) / 2
    const centerY = (t0 + t1) / 2
    const fsq = Math.min(x1 - x0, y1 - y0)
    const fcx = (x0 + x1) / 2
    const fcy = (y0 + y1) / 2
    return {
      x: centerX - side / 2,
      y: centerY - side / 2,
      side,
      cy: centerY,
      fsq,
      fx0: fcx - fsq / 2,
      fy0: fcy - fsq / 2
    }
  }

  /** 主行动按钮：与 puffle 的 “Add to bag” 同一条飞入轨迹，落到胶囊右侧计数。 */
  const addToBag = () => {
    if (stateRef.current !== 'detail' || flyingRef.current) return
    flyingRef.current = true
    const q = plushSquare()
    const fly = document.createElement('div')
    fly.className = 'atelier-fly'
    fly.style.cssText = `position:fixed;left:${q.x}px;top:${q.y}px;width:${q.side}px;height:${q.side}px;z-index:60;pointer-events:none`
    const inner = document.createElement('i')
    inner.style.cssText =
      `display:block;width:100%;height:100%;background-image:url("${plateURLRef.current}");background-repeat:no-repeat;` +
      `background-size:${(1440 / q.fsq) * 100}% ${(960 / q.fsq) * 100}%;` +
      `background-position:${(q.fx0 / (1440 - q.fsq)) * 100}% ${(q.fy0 / (960 - q.fsq)) * 100}%;` +
      'box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 0 1px rgba(248,239,228,.18);border-radius:18%'
    fly.appendChild(inner)
    document.body.appendChild(fly)

    const bub = bubRef.current
    const br = bub?.getBoundingClientRect()
    const bagCx = br ? br.left + br.width / 2 : window.innerWidth - 40
    const bagCy = br ? br.top + br.height / 2 : 40
    const endX = bagCx - (q.x + q.side / 2)
    fly.animate([{ transform: 'translateX(0px)' }, { transform: `translateX(${endX}px)` }], {
      duration: D(702),
      easing: 'cubic-bezier(.4,0,.3,1)',
      fill: 'forwards'
    })

    const startCy = q.cy
    const peakCy = Math.max(bagCy - 18, 6 + 0.11 * q.side)
    const y40 = (startCy + peakCy) / 2 - startCy
    const y72 = peakCy - startCy
    const y100 = bagCy - startCy
    inner.animate(
      [
        { transform: 'translateY(0px) scale(1)', borderRadius: '18%', opacity: 1, offset: 0 },
        { transform: `translateY(${y40}px) scale(.5)`, borderRadius: '50%', opacity: 1, offset: 0.4 },
        { transform: `translateY(${y72}px) scale(.22)`, borderRadius: '50%', opacity: 1, offset: 0.72 },
        { transform: `translateY(${y100}px) scale(.06)`, borderRadius: '50%', opacity: 0.85, offset: 1 }
      ],
      { duration: D(900), easing: 'linear', fill: 'forwards' }
    )

    window.setTimeout(() => {
      fly.remove()
      setBagCount((n) => n + 1)
      pillRef.current?.animate(
        [{ scale: '1' }, { scale: '.93', offset: 0.3 }, { scale: '1.05', offset: 0.65 }, { scale: '1' }],
        { duration: D(420), easing: 'ease-out' }
      )
      bubRef.current?.animate(
        [{ scale: '1' }, { scale: '1.45', offset: 0.3 }, { scale: '.92', offset: 0.65 }, { scale: '1' }],
        { duration: D(480), easing: 'ease-out' }
      )
      flyingRef.current = false
    }, D(900))
  }

  const layoutPhone = React.useCallback(() => {
    const p = Math.min(window.innerWidth / 390, window.innerHeight / 844)
    const ar = 471 / 245
    const topW = 128 * p
    const gap = 14 * p
    const topTop = 96 * p
    const topH = topW / ar
    const botW = 104 * p
    const botH = botW / ar
    const botTop = topTop + topH + 30 * p
    const topLeft = (window.innerWidth - (2 * topW + gap)) / 2
    const botLeft = (window.innerWidth - (3 * botW + 2 * gap)) / 2
    const geom: Array<{ x: number; y: number; w: number; h: number }> = []

    for (let i = 0; i < items.length; i += 1) {
      const w = i < 2 ? topW : botW
      const x = i < 2 ? topLeft + i * (topW + gap) : botLeft + (i - 2) * (botW + gap)
      const y = i < 2 ? topTop : botTop
      const h = i < 2 ? topH : botH
      geom[i] = { x, y, w, h }
      const tile = tileRefs.current[i]
      if (tile) {
        tile.style.left = `${x}px`
        tile.style.top = `${y}px`
        tile.style.width = `${w}px`
        tile.style.height = `${h}px`
      }
      const ml = mlabelsRefs.current[i]
      if (ml) {
        ml.style.left = `${x + w / 2}px`
        ml.style.top = `${y + h + 4 * p}px`
      }
    }
    for (let k = 0; k < reflRefs.current.length; k += 1) {
      const g = geom[2 + k]
      const refl = reflRefs.current[k]
      if (!g || !refl) continue
      refl.style.left = `${g.x}px`
      refl.style.top = `${g.y + g.h + 2 * p}px`
      refl.style.width = `${g.w}px`
      refl.style.height = `${g.h}px`
    }
    tileGeomRef.current = geom
  }, [items.length])

  const paintTileCrops = React.useCallback(
    (url: string) => {
      for (let i = 0; i < items.length; i += 1) {
        const r = RECTS[i]
        const w = r[2] - r[0] + 44
        const h = r[3] - r[1] + 44
        const x0 = r[0] - 22
        const y0 = r[1] - 22
        const bg = `url("${url}")`
        const bs = `${(1440 / w) * 100}% ${(960 / h) * 100}%`
        const bp = `${(x0 / (1440 - w)) * 100}% ${(y0 / (960 - h)) * 100}%`
        const tile = tileRefs.current[i]
        if (tile) {
          tile.style.backgroundImage = bg
          tile.style.backgroundSize = bs
          tile.style.backgroundPosition = bp
        }
        const refl = reflRefs.current[i - 2]
        if (i >= 2 && refl) {
          refl.style.backgroundImage = bg
          refl.style.backgroundSize = bs
          refl.style.backgroundPosition = bp
        }
      }
    },
    [items.length]
  )

  const loadImage = (src: string, cors: boolean) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new window.Image()
      if (cors) im.crossOrigin = 'anonymous'
      im.onload = () => resolve(im)
      im.onerror = () => reject(new Error('image'))
      im.src = src
    })

  const canvasBlob = (c: HTMLCanvasElement, q: number) =>
    new Promise<Blob>((resolve, reject) => {
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('blob'))), 'image/webp', q)
    })

  /** 运行时合成：把眼贴合到图版上，并从图版顶部裁出手机端石墙纹理。 */
  React.useEffect(() => {
    let disposed = false
    const objectUrls: string[] = []

    const run = async () => {
      let plateSrc = PLATE
      let stoneSrc: string | null = null
      try {
        const [plate, eye] = await Promise.all([loadImage(PLATE, true), loadImage(EYE, false)])
        const W = plate.naturalWidth
        const H = plate.naturalHeight
        const k = W / 3504
        const c = document.createElement('canvas')
        c.width = W
        c.height = H
        const ctx = c.getContext('2d')
        if (ctx) {
          ctx.drawImage(plate, 0, 0)
          ctx.drawImage(eye, 331 * k, 1044 * k, 48 * k, 48 * k)
          const blob = await canvasBlob(c, 0.9)
          plateSrc = URL.createObjectURL(blob)
          objectUrls.push(plateSrc)
        }

        const bw = Math.round(W / 2)
        const bh = Math.round(165 * k)
        const sc = document.createElement('canvas')
        sc.width = bw
        sc.height = bh * 8
        const sx = sc.getContext('2d')
        if (sx) {
          for (let i = 0; i < 8; i += 1) {
            if (i % 2 === 0) {
              sx.drawImage(plate, 0, 0, W, 330 * k, 0, i * bh, bw, bh)
            } else {
              sx.save()
              sx.translate(0, (i + 1) * bh)
              sx.scale(1, -1)
              sx.drawImage(plate, 0, 0, W, 330 * k, 0, 0, bw, bh)
              sx.restore()
            }
          }
          stoneSrc = URL.createObjectURL(await canvasBlob(sc, 0.9))
          objectUrls.push(stoneSrc)
        }
      } catch {
        plateSrc = PLATE
        stoneSrc = null
      }

      if (disposed) return
      plateURLRef.current = plateSrc
      if (baseRef.current) baseRef.current.src = plateSrc
      if (focusRef.current) focusRef.current.src = plateSrc
      paintTileCrops(plateSrc)
      if (stoneSrc && mwallRef.current) mwallRef.current.style.backgroundImage = `url("${stoneSrc}")`
      setReady(true)
    }

    void run()
    return () => {
      disposed = true
      objectUrls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [paintTileCrops])

  const hardReset = React.useCallback(() => {
    epochRef.current += 1
    try {
      document.getAnimations().forEach((a) => a.cancel())
    } catch {
      /* noop */
    }
    stateRef.current = 'shelf'
    currentRef.current = -1
    setActive(-1)
    setZoomed(false)
    flyingRef.current = false
    camRef.current = ZERO
    if (cameraRef.current) cameraRef.current.style.transform = ''
    if (mcamRef.current) mcamRef.current.style.transform = ''
    if (shadeRef.current) {
      shadeRef.current.style.transition = 'none'
      shadeRef.current.style.opacity = '0'
    }
    glowRefs.current.forEach((g) => {
      if (!g) return
      g.style.transition = 'none'
      g.style.opacity = '0'
    })
    labelRefs.current.forEach((l) => {
      if (!l) return
      l.style.transition = 'none'
      l.style.opacity = '0'
    })
    tileRefs.current.forEach((t) => {
      const g = t?.querySelector<HTMLSpanElement>('.glow')
      if (!g) return
      g.style.transition = 'none'
      g.style.opacity = '0'
    })
    mlabelsRefs.current.forEach((l) => {
      if (!l) return
      l.style.transition = 'none'
      l.style.opacity = '0'
    })
    panelRef.current?.classList.remove('on')
    if (focusRef.current) focusRef.current.style.opacity = '0'
    clearDim()
    window.requestAnimationFrame(() => {
      glowRefs.current.forEach((g) => { if (g) g.style.transition = '' })
      labelRefs.current.forEach((l) => { if (l) l.style.transition = '' })
      tileRefs.current.forEach((t) => {
        const g = t?.querySelector<HTMLSpanElement>('.glow')
        if (g) g.style.transition = ''
      })
      mlabelsRefs.current.forEach((l) => { if (l) l.style.transition = '' })
      if (shadeRef.current) shadeRef.current.style.transition = ''
    })
  }, [])

  React.useEffect(() => {
    layoutPhone()
    phoneModeRef.current = isPhone()
  }, [layoutPhone])

  React.useEffect(() => {
    const onResize = () => {
      const now = isPhone()
      if (phoneModeRef.current === null) phoneModeRef.current = now
      if (now !== phoneModeRef.current) {
        phoneModeRef.current = now
        hardReset()
        layoutPhone()
        return
      }
      if (now) layoutPhone()
      if (stateRef.current === 'detail') {
        const next = targetFor(currentRef.current)
        camRef.current = next
        const el = isPhone() ? mcamRef.current : cameraRef.current
        if (el) el.style.transform = camStr(next)
        if (camAnimRef.current) camAnimRef.current.cancel()
      }
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hardReset, layoutPhone])

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stateRef.current !== 'detail') return
      if (e.key === 'Escape') {
        e.preventDefault()
        void backToShelf()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        void step(-1)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        void step(1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [backToShelf, step])

  const item = active >= 0 ? items[active] : null

  /** 主按钮：先跑飞入轨迹（puffle 的招牌动作），落袋后就地展开功能。 */
  const enterFeature = () => {
    if (!item || flyingRef.current) return
    const key = item.key
    addToBag()
    window.setTimeout(() => onOpenFeature(key), D(920))
  }

  /**
   * 点空白处取消：
   * 有功能层时先关功能层，否则收起壁龛详情，回到首页货架。
   * 只认「空白」——壁龛、标签、面板、品牌、胶囊等交互元素上的点击不触发。
   */
  const onStageBlankClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (activeFeature) return
    const target = event.target as HTMLElement
    if (target.closest('button, a, input, select, textarea, label, .hit, .label, .panel, .pill, .brand, .feature, .atelier-feature')) return
    if (stateRef.current === 'detail') {
      void backToShelf()
      return
    }
    if (stateRef.current === 'shelf') hardReset()
  }

  /** 功能层打开时，Esc 先退回货架。 */
  React.useEffect(() => {
    if (!activeFeature) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onCloseFeature()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeFeature, onCloseFeature])

  return (
    <div
      ref={rootRef}
      className={cx('atelier-root', ready && 'ready', zoomed && 'zoomed', activeFeature && 'has-feature')}
      data-pathname={pathname}
      onClick={onStageBlankClick}
    >
      {/* 桌面：图版 + 五个壁龛 */}
      <div className="box" aria-hidden={false}>
        <div className="frame">
          <div ref={cameraRef} className="camera">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img ref={baseRef} className="base" alt="五个亮灯的木质壁龛陈列架" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img ref={focusRef} className="focus" alt="" aria-hidden="true" />
            <div className="floorfade" />
            {items.map((_, i) => (
              <div
                key={`glow-${i}`}
                ref={(el) => { glowRefs.current[i] = el }}
                className="glow"
                style={{
                  left: `${((RECTS[i][0] - 22) / 1440) * 100}%`,
                  top: `${((RECTS[i][1] - 22) / 960) * 100}%`,
                  width: `${((RECTS[i][2] - RECTS[i][0] + 44) / 1440) * 100}%`,
                  height: `${((RECTS[i][3] - RECTS[i][1] + 44) / 960) * 100}%`
                }}
              />
            ))}
          </div>

          <div className="ui">
            {items.map((it, i) => (
              <button
                key={`hit-${i}`}
                type="button"
                className="hit"
                aria-label={`${it.label}，${it.meta}，打开`}
                style={{
                  left: `${(RECTS[i][0] / 1440) * 100}%`,
                  top: `${(RECTS[i][1] / 960) * 100}%`,
                  width: `${((RECTS[i][2] - RECTS[i][0]) / 1440) * 100}%`,
                  height: `${((RECTS[i][3] - RECTS[i][1]) / 960) * 100}%`
                }}
                onMouseEnter={() => { if (stateRef.current === 'shelf') setHover(i) }}
                onMouseLeave={() => { if (stateRef.current === 'shelf') setHover(-1) }}
                onFocus={() => { if (stateRef.current === 'shelf') setHover(i) }}
                onBlur={() => { if (stateRef.current === 'shelf') setHover(-1) }}
                onClick={() => { if (stateRef.current === 'shelf') void open(i) }}
              />
            ))}

            {items.map((it, i) => (
              <div
                key={`label-${i}`}
                ref={(el) => { labelRefs.current[i] = el }}
                className="label"
                style={{ left: `${LABELS[i][0]}%`, top: `${LABELS[i][1]}%` }}
              >
                <span className="lname">{it.label}</span>
                <span className="lmeta">
                  <svg viewBox="0 0 10 9" aria-hidden="true">
                    <path
                      d="M5 8.3S.6 5.6.6 2.9A2.3 2.3 0 0 1 5 1.5a2.3 2.3 0 0 1 4.4 1.4C9.4 5.6 5 8.3 5 8.3Z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth=".8"
                    />
                  </svg>
                  <span>{it.meta}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 手机：上二下三 + 倒影 */}
      <div className="mbox">
        <div ref={mcamRef} className="mcam">
          <div ref={mwallRef} className="mwall" />
          {items.map((it, i) => (
            <button
              key={`tile-${i}`}
              ref={(el) => { tileRefs.current[i] = el }}
              type="button"
              className="tile"
              aria-label={`${it.label}，${it.meta}，打开`}
              onMouseEnter={() => { if (stateRef.current === 'shelf') setHover(i) }}
              onMouseLeave={() => { if (stateRef.current === 'shelf') setHover(-1) }}
              onFocus={() => { if (stateRef.current === 'shelf') setHover(i) }}
              onBlur={() => { if (stateRef.current === 'shelf') setHover(-1) }}
              onClick={() => { if (stateRef.current === 'shelf') void open(i) }}
            >
              <span className="glow" />
            </button>
          ))}
          {items.map((it, i) => (
            <div
              key={`mlabel-${i}`}
              ref={(el) => { mlabelsRefs.current[i] = el }}
              className="mlabel"
            >
              <span className="mn">{it.label}</span>
              <span className="mm">{it.meta}</span>
            </div>
          ))}
          {[0, 1, 2].map((k) => (
            <div key={`refl-${k}`} ref={(el) => { reflRefs.current[k] = el }} className="refl" />
          ))}
        </div>
      </div>

      <div className="copy" aria-hidden={zoomed}>
        <p className="eb">Website quality · Monitoring desk</p>
        <h1>五个<em>功能</em>入口</h1>
        <p className="sub">挑一个壁龛，进入对应的功能。</p>
        <p className="mhint">TOUCH A NICHE TO COME CLOSER</p>
      </div>

      <div ref={shadeRef} className="shade" />

      <button type="button" className="brand" onClick={onCloseFeature} aria-label="返回货架">
        <span className="word">YEHAI</span>
        <span className="tag">QUALITY ATELIER</span>
      </button>

      <p className="hint">SELECT A NICHE TO ENTER</p>

      <nav className="pill" aria-label="主导航">
        <span ref={pillRef} style={{ display: 'contents' }}>
          {items.map((it, i) => (
            <React.Fragment key={`pill-${i}`}>
              {i > 0 && <span className="dot" aria-hidden="true" data-phone={i > 1 ? 'hide' : undefined}>·</span>}
              <button
                type="button"
                onClick={() => onOpenFeature(it.key)}
                aria-current={activeFeature === it.key ? 'page' : undefined}
                data-phone={i > 1 ? 'hide' : undefined}
              >
                {it.label}
              </button>
            </React.Fragment>
          ))}
        </span>
        <span ref={bubRef} className="bub" aria-label={`已加入 ${bagCount} 项`}>
          {bagCount}
        </span>
      </nav>

      <section className={cx('panel', active >= 0 && 'on')} aria-live="polite">
        <div className="g">
          <p className="peb">{item ? item.eyebrow : ''}</p>
        </div>
        <div className="g">
          <h2 className="pname">
            {item ? item.title : ''} {item ? <em>{item.accent}</em> : null}
          </h2>
          <p className="pdesc">{item ? item.desc : ''}</p>
        </div>
        <div className="g">
          <div className="prows">
            {(item?.rows ?? []).map((row) => (
              <div className="prow" key={row.k}>
                <span className="k">{row.k}</span>
                <span>{row.v}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="g">
          <div className="pprice">
            <span className="amt">{item ? item.amount : ''}</span>
            <span className="psz">{item ? item.unit : ''}</span>
          </div>
          <button className="add" type="button" onClick={enterFeature}>
            {item ? item.action : ''}
          </button>
          <div className="pfoot">
            <button className="pback" type="button" onClick={() => void backToShelf()}>
              <svg viewBox="0 0 12 10" aria-hidden="true">
                <path d="M5.5 1 1 5l4.5 4M1 5h10" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              返回货架
            </button>
            <div className="pnav">
              <button className="arrow" type="button" aria-label="上一个" onClick={() => void step(-1)}>
                <svg viewBox="0 0 8 12" aria-hidden="true">
                  <path d="M6.5 1 1.5 6l5 5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <span className="pcount">{`0${(active >= 0 ? active : 0) + 1} / 0${items.length}`}</span>
              <button className="arrow" type="button" aria-label="下一个" onClick={() => void step(1)}>
                <svg viewBox="0 0 8 12" aria-hidden="true">
                  <path d="M1.5 1 6.5 6l-5 5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
