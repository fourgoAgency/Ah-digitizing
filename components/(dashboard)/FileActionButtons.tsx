"use client"

import { useEffect, useState } from "react"
import { Download, Eye, FileWarning, X } from "lucide-react"

// File types a browser can render inline in a new tab. Anything else (DST, EMB, AI, ZIP, ...) gets downloaded
// by the browser instead of opening, so for those we show a dialog with a download button.
const BROWSER_VIEWABLE = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "avif", "ico",
  "pdf", "txt", "csv", "json", "html", "htm",
  "mp4", "webm", "ogg", "mp3", "wav",
])

export function getFileExtension(fileName: string) {
  const clean = fileName.split("?")[0]
  return clean.includes(".") ? clean.split(".").pop()!.toLowerCase() : ""
}

export function isBrowserViewable(fileName: string) {
  return BROWSER_VIEWABLE.has(getFileExtension(fileName))
}

export function getDownloadHref(url: string, fileName: string) {
  return `/api/file/download?url=${encodeURIComponent(url)}&name=${encodeURIComponent(fileName)}`
}


type Props = { url: string; fileName: string }

export default function FileActionButtons({ url, fileName }: Props) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const extension = getFileExtension(fileName)
  const viewable = isBrowserViewable(fileName)

  useEffect(() => {
    if (!dialogOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDialogOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [dialogOpen])

  const openClass =
    "inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50"
  const downloadClass =
    "inline-flex items-center gap-2 rounded-md bg-green-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-green-700"

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {viewable ? (
          <a href={url} target="_blank" rel="noreferrer" className={openClass}>
            <Eye className="h-3.5 w-3.5" />
            Open
          </a>
        ) : (
          <button type="button" onClick={() => setDialogOpen(true)} className={openClass}>
            <Eye className="h-3.5 w-3.5" />
            Open
          </button>
        )}
        <a href={getDownloadHref(url, fileName)} download={fileName} className={downloadClass}>
          <Download className="h-3.5 w-3.5" />
          Download
        </a>
      </div>

      {dialogOpen ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="file-open-dialog-title"
          onClick={() => setDialogOpen(false)}
        >
          <div className="relative w-full max-w-sm rounded-lg bg-white p-6 text-center shadow-xl" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              onClick={() => setDialogOpen(false)}
              className="absolute right-3 top-3 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600">
              <FileWarning className="h-6 w-6" />
            </div>
            <h3 id="file-open-dialog-title" className="mt-4 text-base font-bold text-slate-950">
              Can&apos;t open this file in the browser
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Browsers can&apos;t open{" "}
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold uppercase text-slate-800">
                .{extension || "unknown"}
              </span>{" "}
              files. Download it and open it with the right software.
            </p>
            <p className="mt-3 break-all text-xs text-slate-400">{fileName}</p>
            <a
              href={getDownloadHref(url, fileName)}
              download={fileName}
              onClick={() => setDialogOpen(false)}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-md bg-green-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-700"
            >
              <Download className="h-4 w-4" />
              Download .{extension || "file"}
            </a>
          </div>
        </div>
      ) : null}
    </>
  )
}
