"use client"

type Props = {
  currentPage: number
  pageCount: number
  onPageChange: (page: number) => void
}

/** Page numbers to show: always first and last, plus a window around the current page, with gaps as null. */
function getPageItems(currentPage: number, pageCount: number): (number | null)[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1)
  const start = Math.max(2, Math.min(currentPage - 1, pageCount - 4))
  const end = Math.min(pageCount - 1, Math.max(currentPage + 1, 5))
  const items: (number | null)[] = [1]
  if (start > 2) items.push(null)
  for (let page = start; page <= end; page += 1) items.push(page)
  if (end < pageCount - 1) items.push(null)
  items.push(pageCount)
  return items
}

export default function Pagination({ currentPage, pageCount, onPageChange }: Props) {
  const arrow = "h-8 min-w-8 rounded text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"

  return (
    <nav className="flex items-center gap-1" aria-label="Pagination">
      <button type="button" onClick={() => onPageChange(Math.max(currentPage - 1, 1))} disabled={currentPage <= 1} className={arrow} aria-label="Previous page">
        ←
      </button>
      {getPageItems(currentPage, pageCount).map((pageNumber, index) =>
        pageNumber === null ? (
          <span key={`gap-${index}`} className="px-1.5 text-slate-400">
            …
          </span>
        ) : (
          <button
            key={pageNumber}
            type="button"
            onClick={() => onPageChange(pageNumber)}
            aria-current={pageNumber === currentPage ? "page" : undefined}
            className={`h-8 min-w-8 rounded ${pageNumber === currentPage ? "bg-blue-50 font-semibold text-blue-600" : "hover:bg-slate-100"}`}
          >
            {pageNumber}
          </button>
        )
      )}
      <button type="button" onClick={() => onPageChange(Math.min(currentPage + 1, pageCount))} disabled={currentPage >= pageCount} className={arrow} aria-label="Next page">
        →
      </button>
    </nav>
  )
}
