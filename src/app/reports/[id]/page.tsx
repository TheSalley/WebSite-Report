import PrintButton from '@/components/PrintButton'
import { FileDown } from 'lucide-react'
import { buildReportData, buildReportHtml } from '@/lib/report/report-service'

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  let html = ''
  let error = ''
  try {
    const data = await buildReportData(Number(id))
    html = await buildReportHtml(data)
  } catch (e) {
    error = (e as Error).message
  }

  return (
    <div className="app-page app-page--report-preview mx-auto max-w-4xl">
      <div className="report-preview-heading no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="eyebrow mb-1.5">Report preview</div>
          <h1 className="display-title">报告 # {id}</h1>
        </div>
        {!error && (
        <div className="flex gap-2">
          <a
            href={`/api/tasks/${id}/report?format=pdf`}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm shadow-primary/20 transition-colors hover:bg-primary-hover"
          >
            <FileDown className="h-4 w-4" /> 下载 PDF
          </a>
          <PrintButton>打印</PrintButton>
        </div>
      )}
      </div>
      {error ? (
        <div className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          报告生成失败：{error}
        </div>
      ) : (
        <div className="report-print-area overflow-hidden rounded-2xl border border-border bg-white shadow-md" dangerouslySetInnerHTML={{ __html: html }} />
      )}
    </div>
  )
}

