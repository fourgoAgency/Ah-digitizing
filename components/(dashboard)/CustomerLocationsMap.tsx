"use client"

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import { MapPin, Minus, Plus, RotateCcw } from "lucide-react"
import { countryCentroids } from "@/lib/country-centroids"
import { WORLD_MAP_HEIGHT, WORLD_MAP_WIDTH, projectToMap, worldMapPaths } from "@/lib/world-map-paths"

export type LocationSource = "quote" | "freeQuote"

export type LocationPoint = {
  id: string
  source: LocationSource
  /** Country as stored in Firebase: ISO-2 code or a country name. */
  country: string
  date: Date | null
}

type RangeKey = "7" | "30" | "90" | "all"

const SOURCES: { key: LocationSource; label: string; chip: string }[] = [
  { key: "quote", label: "Orders", chip: "bg-violet-600" },
  { key: "freeQuote", label: "Free Quotes", chip: "bg-amber-500" },
]

const RANGES: { key: RangeKey; label: string }[] = [
  { key: "7", label: "7 days" },
  { key: "30", label: "30 days" },
  { key: "90", label: "90 days" },
  { key: "all", label: "All time" },
]

type CountryStat = { code: string; name: string; total: number; quote: number; freeQuote: number }
type ViewBox = { x: number; y: number; w: number; h: number }

const FULL_VIEW: ViewBox = { x: 0, y: 0, w: WORLD_MAP_WIDTH, h: WORLD_MAP_HEIGHT }
const EMPTY_FILL = "#e2e8f0"
// Sequential blue scale (light -> dark) for countries with submissions.
const SCALE_FROM = [191, 219, 254]
const SCALE_TO = [29, 78, 216]

const displayNames = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["en"], { type: "region" }) : null

function countryName(code: string) {
  try {
    return displayNames?.of(code) || code
  } catch {
    return code
  }
}

// Reverse lookup so countries stored by name ("United States") still resolve to a code.
const nameToCode = new Map<string, string>()
Object.keys(countryCentroids).forEach((code) => nameToCode.set(countryName(code).toLowerCase(), code))
;[["usa", "US"], ["united states of america", "US"], ["uk", "GB"], ["england", "GB"], ["uae", "AE"]].forEach(([name, code]) => nameToCode.set(name, code))

function normalizeCountry(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const upper = trimmed.toUpperCase()
  if (countryCentroids[upper] || worldMapPaths[upper]) return upper
  return nameToCode.get(trimmed.toLowerCase()) ?? null
}

function flagEmoji(code: string) {
  return code.replace(/./g, (char) => String.fromCodePoint(127397 + char.charCodeAt(0)))
}

function scaleColor(ratio: number) {
  const t = 0.15 + Math.sqrt(Math.min(Math.max(ratio, 0), 1)) * 0.85
  const rgb = SCALE_FROM.map((from, index) => Math.round(from + (SCALE_TO[index] - from) * t))
  return `rgb(${rgb.join(",")})`
}

function clampView(view: ViewBox): ViewBox {
  const w = Math.min(Math.max(view.w, WORLD_MAP_WIDTH / 8), WORLD_MAP_WIDTH)
  const h = (w * WORLD_MAP_HEIGHT) / WORLD_MAP_WIDTH
  return {
    w,
    h,
    x: Math.min(Math.max(view.x, 0), WORLD_MAP_WIDTH - w),
    y: Math.min(Math.max(view.y, 0), WORLD_MAP_HEIGHT - h),
  }
}

export default function CustomerLocationsMap({ points, referenceDate }: { points: LocationPoint[]; referenceDate: Date }) {
  const [activeSources, setActiveSources] = useState<Set<LocationSource>>(() => new Set(["quote", "freeQuote"]))
  const [range, setRange] = useState<RangeKey>("all")
  const [hovered, setHovered] = useState<{ code: string; x: number; y: number } | null>(null)
  const [view, setView] = useState<ViewBox>(FULL_VIEW)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<{ startX: number; startY: number; view: ViewBox; moved: boolean } | null>(null)

  const { countries, byCode, unknownCount, totalCount } = useMemo(() => {
    const cutoff = range === "all" ? null : referenceDate.getTime() - Number(range) * 24 * 60 * 60 * 1000
    const stats = new Map<string, CountryStat>()
    let unknown = 0
    let total = 0

    points.forEach((point) => {
      if (!activeSources.has(point.source)) return
      if (cutoff !== null && (!point.date || point.date.getTime() < cutoff)) return
      total += 1
      const code = normalizeCountry(point.country)
      if (!code) {
        unknown += 1
        return
      }
      const stat = stats.get(code) ?? { code, name: countryName(code), total: 0, quote: 0, freeQuote: 0 }
      stat.total += 1
      stat[point.source] += 1
      stats.set(code, stat)
    })

    return {
      countries: [...stats.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
      byCode: stats,
      unknownCount: unknown,
      totalCount: total,
    }
  }, [points, activeSources, range, referenceDate])

  const maxTotal = countries[0]?.total || 1
  // Countries too small to have an outline at this map scale (e.g. Singapore, Bahrain) are drawn as dots.
  const dotCountries = countries.filter((country) => !worldMapPaths[country.code] && countryCentroids[country.code])
  const hoveredStat = hovered ? byCode.get(hovered.code) : undefined
  const zoom = WORLD_MAP_WIDTH / view.w

  function toggleSource(key: LocationSource) {
    setActiveSources((current) => {
      const next = new Set(current)
      if (next.has(key)) {
        if (next.size > 1) next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  function zoomBy(factor: number) {
    setView((current) => {
      const w = current.w / factor
      const h = (w * WORLD_MAP_HEIGHT) / WORLD_MAP_WIDTH
      return clampView({ x: current.x + (current.w - w) / 2, y: current.y + (current.h - h) / 2, w, h })
    })
  }

  function trackHover(event: { clientX: number; clientY: number }, code: string) {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    setHovered({ code, x: event.clientX - rect.left, y: event.clientY - rect.top })
  }

  function onPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    dragRef.current = { startX: event.clientX, startY: event.clientY, view, moved: false }
  }

  function onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    const drag = dragRef.current
    const rect = containerRef.current?.getBoundingClientRect()
    if (!drag || !rect) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return
    if (!drag.moved) event.currentTarget.setPointerCapture(event.pointerId)
    drag.moved = true
    setHovered(null)
    const unitsPerPixel = drag.view.w / rect.width
    setView(clampView({ ...drag.view, x: drag.view.x - dx * unitsPerPixel, y: drag.view.y - dy * unitsPerPixel }))
  }

  function onPointerUp() {
    dragRef.current = null
  }

  const topCountries = countries.slice(0, 8)
  const iconButton = "flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50 disabled:opacity-40"

  return (
    <article className="rounded-md bg-white p-5 shadow-sm ring-1 ring-slate-100">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-950">Customer Locations</h2>
          <p className="mt-1 text-xs text-slate-400">Where quote and free quote requests are coming from</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {SOURCES.map((source) => {
            const active = activeSources.has(source.key)
            return (
              <button
                key={source.key}
                type="button"
                onClick={() => toggleSource(source.key)}
                aria-pressed={active}
                className={`inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-semibold transition ${
                  active ? "border-slate-300 bg-white text-slate-800 shadow-sm" : "border-slate-200 bg-slate-50 text-slate-400"
                }`}
              >
                <span className={`h-2.5 w-2.5 rounded-full ${active ? source.chip : "bg-slate-300"}`} />
                {source.label}
              </button>
            )
          })}
          <select
            value={range}
            onChange={(event) => setRange(event.target.value as RangeKey)}
            className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-400"
            aria-label="Time range"
          >
            {RANGES.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
        <div ref={containerRef} className="relative overflow-hidden rounded-md bg-slate-50 ring-1 ring-slate-100">
          <svg
            viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
            className={`block h-auto w-full touch-none select-none ${zoom > 1 ? "cursor-grab active:cursor-grabbing" : ""}`}
            role="img"
            aria-label="World map of quote requests by country"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={() => {
              onPointerUp()
              setHovered(null)
            }}
          >
            {Object.entries(worldMapPaths).map(([code, path]) => {
              const stat = byCode.get(code)
              const isHovered = hovered?.code === code
              return (
                <path
                  key={code}
                  d={path}
                  fill={stat ? scaleColor(stat.total / maxTotal) : EMPTY_FILL}
                  stroke={isHovered ? "#0f172a" : "#ffffff"}
                  strokeWidth={(isHovered ? 1.2 : 0.5) / zoom}
                  strokeLinejoin="round"
                  className="transition-[fill] duration-200"
                  onPointerMove={(event) => !dragRef.current?.moved && trackHover(event, code)}
                />
              )
            })}
            {dotCountries.map((country) => {
              const [lat, lon] = countryCentroids[country.code]
              const [cx, cy] = projectToMap(lat, lon)
              return (
                <circle
                  key={country.code}
                  cx={cx}
                  cy={cy}
                  r={(3 + Math.sqrt(country.total / maxTotal) * 4) / Math.sqrt(zoom)}
                  fill={scaleColor(country.total / maxTotal)}
                  stroke="#ffffff"
                  strokeWidth={0.8 / zoom}
                  onPointerMove={(event) => !dragRef.current?.moved && trackHover(event, country.code)}
                />
              )
            })}
          </svg>

          {hovered ? (
            <div
              className="pointer-events-none absolute z-10 min-w-40 -translate-x-1/2 -translate-y-full rounded-md bg-slate-900 px-3 py-2 text-xs text-white shadow-lg"
              style={{ left: hovered.x, top: hovered.y - 12 }}
            >
              <p className="font-bold">
                {flagEmoji(hovered.code)} {countryName(hovered.code)}
              </p>
              {hoveredStat ? (
                <div className="mt-1 space-y-0.5">
                  {SOURCES.filter((source) => activeSources.has(source.key)).map((source) => (
                    <p key={source.key} className="flex items-center justify-between gap-4">
                      <span className="inline-flex items-center gap-1.5 text-slate-300">
                        <span className={`h-2 w-2 rounded-full ${source.chip}`} />
                        {source.label}
                      </span>
                      <span className="font-semibold">{hoveredStat[source.key]}</span>
                    </p>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-slate-400">No requests yet</p>
              )}
            </div>
          ) : null}

          <div className="absolute right-2 top-2 flex flex-col gap-1">
            <button type="button" className={iconButton} onClick={() => zoomBy(1.6)} disabled={zoom >= 8} aria-label="Zoom in">
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button type="button" className={iconButton} onClick={() => zoomBy(1 / 1.6)} disabled={zoom <= 1} aria-label="Zoom out">
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button type="button" className={iconButton} onClick={() => setView(FULL_VIEW)} disabled={zoom <= 1} aria-label="Reset map">
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="absolute bottom-2 left-2 flex items-center gap-2 rounded bg-white/90 px-2 py-1 text-[10px] font-medium text-slate-500 shadow-sm">
            <span>Fewer</span>
            <span className="h-2 w-20 rounded-full" style={{ background: `linear-gradient(to right, ${scaleColor(0)}, ${scaleColor(1)})` }} />
            <span>More</span>
          </div>
        </div>

        <div className="flex flex-col">
          <div className="flex items-baseline justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Top countries</p>
            <p className="text-xs text-slate-400">{countries.length} total</p>
          </div>
          {topCountries.length > 0 ? (
            <ul className="mt-3 space-y-3">
              {topCountries.map((country) => (
                <li key={country.code} onMouseEnter={() => setHovered(null)}>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2 font-medium text-slate-800">
                      <span aria-hidden>{flagEmoji(country.code)}</span>
                      <span className="truncate">{country.name}</span>
                    </span>
                    <span className="shrink-0 font-semibold text-slate-900">{country.total}</span>
                  </div>
                  <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-slate-100" style={{ width: `${Math.max((country.total / maxTotal) * 100, 6)}%` }}>
                    {SOURCES.filter((source) => activeSources.has(source.key) && country[source.key] > 0).map((source) => (
                      <span key={source.key} className={source.chip} style={{ width: `${(country[source.key] / country.total) * 100}%` }} />
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-6 flex flex-1 flex-col items-center justify-center rounded-md border border-dashed border-slate-200 p-6 text-center">
              <MapPin className="h-6 w-6 text-slate-300" />
              <p className="mt-2 text-xs text-slate-400">No requests with a country for this filter yet.</p>
            </div>
          )}
          <div className="mt-auto pt-4 text-[11px] leading-relaxed text-slate-400">
            {totalCount} request{totalCount === 1 ? "" : "s"} in range
            {unknownCount > 0 ? ` · ${unknownCount} without a country` : ""}
          </div>
        </div>
      </div>
    </article>
  )
}
