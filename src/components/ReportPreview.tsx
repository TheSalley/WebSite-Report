'use client'

import * as React from 'react'

const A4_HEIGHT_RATIO = 297 / 210
const MIN_PAGE_HEIGHT = 480

type BlockUnit = {
  kind: 'block'
  block: HTMLElement
}

type TableUnit = {
  kind: 'table'
  wrapper: HTMLElement | null
  table: HTMLTableElement
  rows: HTMLTableRowElement[]
}

type FlowUnit = BlockUnit | TableUnit

type PageParts = {
  section: HTMLElement
  root: HTMLElement
  footer: HTMLElement
}

type TableSegment = {
  host: HTMLElement
  tbody: HTMLTableSectionElement
}

function createPage(container: HTMLElement, pageHeight: number): PageParts {
  const section = document.createElement('section')
  section.className = 'report-page report-print-area'
  section.style.minHeight = `${pageHeight}px`

  const root = document.createElement('div')
  root.className = 'report-root'

  const footer = document.createElement('div')
  footer.className = 'report-page-footer'
  // 占位文本与正式页码同字号，确保测量高度时页脚已经占位
  footer.textContent = '第 1 / 1 页'

  section.append(root, footer)
  container.append(section)
  return { section, root, footer }
}

function isOverflowing(page: PageParts, pageHeight: number): boolean {
  return page.section.getBoundingClientRect().height > pageHeight + 0.5
}

function isSectionHeading(node: Element | null): node is HTMLElement {
  return node instanceof HTMLElement && node.matches('h2.section-title')
}

function popTrailingHeading(page: PageParts): HTMLElement | null {
  const last = page.root.lastElementChild
  if (!isSectionHeading(last)) return null
  last.remove()
  return last
}

function tableRows(table: HTMLTableElement): HTMLTableRowElement[] {
  const bodyRows = Array.from(table.querySelectorAll(':scope > tbody > tr')) as HTMLTableRowElement[]
  if (bodyRows.length > 0) return bodyRows
  return Array.from(table.querySelectorAll('tr')).filter((row) => !row.closest('thead')) as HTMLTableRowElement[]
}

function toFlowUnits(reportRoot: HTMLElement): FlowUnit[] {
  const units: FlowUnit[] = []

  for (const child of Array.from(reportRoot.children)) {
    if (!(child instanceof HTMLElement)) continue

    // 检测明细与问题清单允许按行分页，并在续页重复表头
    if (child instanceof HTMLTableElement && child.matches('table.contract-table.main-table')) {
      units.push({ kind: 'table', wrapper: null, table: child, rows: tableRows(child) })
      continue
    }

    if (child.matches('.pageset-table-wrap')) {
      const tables = Array.from(child.children).filter(
        (node): node is HTMLTableElement => node instanceof HTMLTableElement && node.matches('table.contract-table.main-table')
      )
      if (tables.length === 1 && child.children.length === 1) {
        units.push({ kind: 'table', wrapper: child, table: tables[0], rows: tableRows(tables[0]) })
        continue
      }
    }

    units.push({ kind: 'block', block: child })
  }

  return units
}

function cloneRow(row: HTMLTableRowElement, index: number): HTMLTableRowElement {
  const clone = row.cloneNode(true) as HTMLTableRowElement
  if (row.closest('table.contract-table.main-table')) {
    // 拆分到不同页后，tbody 的行号会从 1 重新开始；记录原行号以保留斑马纹
    clone.classList.add(index % 2 === 1 ? 'report-row-even' : 'report-row-odd')
  }
  return clone
}

function createTableSegment(unit: TableUnit): TableSegment {
  const table = unit.table.cloneNode(false) as HTMLTableElement
  for (const child of Array.from(unit.table.children)) {
    if (child.matches('caption, colgroup, thead')) table.append(child.cloneNode(true))
  }

  const originalBody = unit.table.tBodies[0]
  const tbody = originalBody
    ? (originalBody.cloneNode(false) as HTMLTableSectionElement)
    : document.createElement('tbody')
  table.append(tbody)

  let host: HTMLElement = table
  if (unit.wrapper) {
    const wrapper = unit.wrapper.cloneNode(false) as HTMLElement
    wrapper.append(table)
    host = wrapper
  }
  return { host, tbody }
}

function paginate(source: HTMLElement, pagesContainer: HTMLElement, pageWidth: number): number {
  const sourceReport = source.querySelector<HTMLElement>('.report-root')
  if (!sourceReport || pageWidth <= 0) return 0

  const pageHeight = Math.max(MIN_PAGE_HEIGHT, Math.round(pageWidth * A4_HEIGHT_RATIO))
  pagesContainer.replaceChildren()

  let current = createPage(pagesContainer, pageHeight)
  const newPage = () => {
    current = createPage(pagesContainer, pageHeight)
  }

  const appendBlock = (sourceBlock: HTMLElement) => {
    const clone = sourceBlock.cloneNode(true) as HTMLElement
    current.root.append(clone)
    if (!isOverflowing(current, pageHeight)) return
    if (current.root.childElementCount === 1) return // 单个块高于整页时允许页面自适应，避免裁切内容

    clone.remove()
    const movedHeading = popTrailingHeading(current)
    if (current.root.firstElementChild) newPage()
    if (movedHeading) current.root.append(movedHeading)
    current.root.append(clone)
  }

  const appendTable = (unit: TableUnit) => {
    const rows = unit.rows
    let segment = createTableSegment(unit)
    current.root.append(segment.host)

    if (rows.length === 0) {
      if (!isOverflowing(current, pageHeight)) return
      segment.host.remove()
      const movedHeading = popTrailingHeading(current)
      if (current.root.firstElementChild) newPage()
      if (movedHeading) current.root.append(movedHeading)
      current.root.append(segment.host)
      return
    }

    let rowIndex = 0
    while (rowIndex < rows.length) {
      const rowClone = cloneRow(rows[rowIndex], rowIndex)
      segment.tbody.append(rowClone)

      if (!isOverflowing(current, pageHeight)) {
        rowIndex += 1
        continue
      }

      rowClone.remove()
      if (segment.tbody.rows.length > 0) {
        // 本页已经有表格内容：在溢出行前换页，并重复表头
        newPage()
        segment = createTableSegment(unit)
        current.root.append(segment.host)
        segment.tbody.append(cloneRow(rows[rowIndex], rowIndex))
        rowIndex += 1
        continue
      }

      // 首个数据行连同前文一起放不下：把它和所属标题一起移到新页
      segment.host.remove()
      const movedHeading = popTrailingHeading(current)
      if (current.root.firstElementChild) {
        newPage()
        if (movedHeading) current.root.append(movedHeading)
        segment = createTableSegment(unit)
        current.root.append(segment.host)
        segment.tbody.append(cloneRow(rows[rowIndex], rowIndex))
        rowIndex += 1
        continue
      }

      // 当前页别无内容：保留该行并让页面自适应，避免超长行被截断
      if (movedHeading) current.root.append(movedHeading)
      current.root.append(segment.host)
      segment.tbody.append(cloneRow(rows[rowIndex], rowIndex))
      rowIndex += 1
    }
  }

  for (const unit of toFlowUnits(sourceReport)) {
    if (unit.kind === 'table') appendTable(unit)
    else appendBlock(unit.block)
  }

  for (const page of Array.from(pagesContainer.querySelectorAll<HTMLElement>(':scope > .report-page'))) {
    if (!page.querySelector('.report-root')?.firstElementChild) page.remove()
  }

  const pages = Array.from(pagesContainer.querySelectorAll<HTMLElement>(':scope > .report-page'))
  const total = pages.length
  pages.forEach((page, index) => {
    page.setAttribute('aria-label', `第 ${index + 1} 页，共 ${total} 页`)
    const footer = page.querySelector<HTMLElement>('.report-page-footer')
    if (footer) footer.textContent = `第 ${index + 1} / ${total} 页`
  })
  return total
}

function waitForImages(source: HTMLElement): Promise<void> {
  const images = Array.from(source.querySelectorAll('img'))
  if (images.length === 0) return Promise.resolve()
  return Promise.all(
    images.map(
      (image) =>
        new Promise<void>((resolve) => {
          if (image.complete) {
            resolve()
            return
          }
          let settled = false
          const finish = () => {
            if (settled) return
            settled = true
            resolve()
          }
          image.addEventListener('load', finish, { once: true })
          image.addEventListener('error', finish, { once: true })
          window.setTimeout(finish, 1200)
        })
    )
  ).then(() => undefined)
}

export default function ReportPreview({ html }: { html: string }) {
  const layoutRef = React.useRef<HTMLDivElement>(null)
  const pagesRef = React.useRef<HTMLDivElement>(null)
  const sourceRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const layout = layoutRef.current
    const pages = pagesRef.current
    const source = sourceRef.current
    if (!layout || !pages || !source) return

    layout.classList.remove('is-paginated', 'is-measuring')
    pages.replaceChildren()
    source.removeAttribute('aria-hidden')

    let disposed = false
    let raf = 0
    let pendingForce = false
    let lastWidth = -1

    const run = (force = false) => {
      if (disposed) return
      const width = Math.round(layout.clientWidth)
      if (width <= 0) return
      if (!force && Math.abs(width - lastWidth) < 1) return

      layout.classList.remove('is-paginated')
      layout.classList.add('is-measuring')
      const total = paginate(source, pages, width)
      if (total === 0) {
        layout.classList.remove('is-measuring')
        source.removeAttribute('aria-hidden')
        lastWidth = width
        return
      }

      layout.classList.remove('is-measuring')
      layout.classList.add('is-paginated')
      source.setAttribute('aria-hidden', 'true')
      lastWidth = width
    }

    const schedule = (force = false) => {
      if (disposed) return
      pendingForce = pendingForce || force
      if (raf) window.cancelAnimationFrame(raf)
      raf = window.requestAnimationFrame(() => {
        raf = 0
        const shouldForce = pendingForce
        pendingForce = false
        run(shouldForce)
      })
    }

    const onResize = () => {
      if (Math.round(layout.clientWidth) !== lastWidth) schedule(false)
    }

    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onResize)
      observer.observe(layout)
    } else {
      window.addEventListener('resize', onResize)
    }
    schedule(true)

    void waitForImages(source).then(() => {
      if (!disposed) schedule(true)
    })

    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => schedule(true)).catch(() => undefined)
    }

    return () => {
      disposed = true
      if (raf) window.cancelAnimationFrame(raf)
      observer?.disconnect()
      window.removeEventListener('resize', onResize)
    }
  }, [html])

  return (
    <div className="report-preview-layout" ref={layoutRef}>
      <div className="report-preview-pages" ref={pagesRef} />
      <div
        className="report-preview-source report-print-area overflow-hidden rounded-2xl border border-border bg-white shadow-md"
        ref={sourceRef}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  )
}
