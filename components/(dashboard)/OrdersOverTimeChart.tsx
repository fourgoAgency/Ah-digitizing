"use client"

import { useMemo, useState } from "react"

type RangeKey = "12h" | "7d" | "30d"

const RANGES: { key: RangeKey; label: string; current: string; previous: string }[] = [
  { key: "12h", label: "Last 12 Hours", current: "Today", previous: "Yesterday" },
  { key: "7d", label: "Last 7 Days", current: "Last 7 days", previous: "Previous 7 days" },
  { key: "30d", label: "Last 30 Days", current: "Last 30 days", previous: "Previous 30 days" },
]

// Chart geometry (SVG viewBox units).
const VIEW_W = 760
const VIEW_H = 300
const PLOT_LEFT = 44
const PLOT_RIGHT = 744
const PLOT_TOP = 24
const PLOT_BOTTOM = 250
const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

type Bucket = { start: number; end: number; label: string; title: string }

function buildBuckets(range: RangeKey, now: Date): Bucket[] {
  if (range === "12h") {
    const currentHour = new Date(now)
    currentHour.setMinutes(0, 0, 0)
    return Array.from({ length: 12 }, (_, index) => {
      const start = currentHour.getTime() - (11 - index) * HOUR
      const date = new Date(start)
      const label = date.toLocaleTimeString("en-US", { hour: "numeric", hour12: true })
      return { start, end: start + HOUR, label, title: label }
    })
  }

  const days = range === "7d" ? 7 : 30
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  return Array.from({ length: days }, (_, index) => {
    const day = new Date(today)
    day.setDate(today.getDate() - (days - 1 - index))
    const next = new Date(day)
    next.setDate(day.getDate() + 1)
    return {
      start: day.getTime(),
      end: next.getTime(),
      label: day.toLocaleDateString("en-US", range === "7d" ? { weekday: "short" } : { month: "short", day: "numeric" }),
      title: day.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
    }
  })
}

/** Round the axis max up to a tidy number so the gridlines read cleanly. */
function niceMax(value: number) {
  if (value <= 4) return 4
  const magnitude = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 2.5, 5, 10].map((multiple) => multiple * magnitude).find((candidate) => candidate * 4 >= value) ?? value
  return step * 4
}

export default function OrdersOverTimeChart({ dates, referenceDate }: { dates: (Date | null)[]; referenceDate: Date }) {
  const [range, setRange] = useState<RangeKey>("12h")
  const rangeInfo = RANGES.find((item) => item.key === range) ?? RANGES[0]

  const chart = useMemo(() => {
    const buckets = buildBuckets(range, referenceDate)
    // The comparison line is the same buckets shifted back one full period (12h range compares with yesterday).
    const shift = range === "12h" ? DAY : buckets.length * DAY
    const times = dates.filter((date): date is Date => date !== null).map((date) => date.getTime())
    const countIn = (start: number, end: number) => times.filter((time) => time >= start && time < end).length

    const current = buckets.map((bucket) => countIn(bucket.start, bucket.end))
    const previous = buckets.map((bucket) => countIn(bucket.start - shift, bucket.end - shift))
    const max = niceMax(Math.max(...current, ...previous, 1))
    const step = (PLOT_RIGHT - PLOT_LEFT) / Math.max(buckets.length - 1, 1)
    const x = (index: number) => PLOT_LEFT + index * step
    const y = (value: number) => PLOT_BOTTOM - (value / max) * (PLOT_BOTTOM - PLOT_TOP)
    const path = (values: number[]) => values.map((value, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join(" ")
    // Show at most ~8 x-axis labels so 30-day labels don't overlap.
    const labelEvery = Math.ceil(buckets.length / 8)

    return {
      buckets,
      current,
      previous,
      currentPath: path(current),
      previousPath: path(previous),
      ticks: [0, 1, 2, 3, 4].map((index) => (max / 4) * index),
      x,
      y,
      labelEvery,
      currentTotal: current.reduce((sum, value) => sum + value, 0),
      previousTotal: previous.reduce((sum, value) => sum + value, 0),
    }
  }, [dates, range, referenceDate])

  const change =
    chart.previousTotal > 0
      ? ((chart.currentTotal - chart.previousTotal) / chart.previousTotal) * 100
      : chart.currentTotal > 0
        ? 100
        : 0

  return (
    <article className="rounded-md bg-white p-5 shadow-sm ring-1 ring-slate-100">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-950">Orders Over Time</h2>
          <div className="mt-5 flex gap-10">
            <div>
              <p className="text-xl font-bold text-slate-950">
                {chart.currentTotal}
                <span className={`ml-2 text-xs font-semibold ${change >= 0 ? "text-emerald-500" : "text-rose-500"}`}>
                  {change >= 0 ? "+" : ""}
                  {change.toFixed(0)}%
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-400">Orders {rangeInfo.current.toLowerCase()}</p>
            </div>
            <div>
              <p className="text-xl font-bold text-slate-950">{chart.previousTotal}</p>
              <p className="mt-1 text-xs text-slate-400">Orders {rangeInfo.previous.toLowerCase()}</p>
            </div>
          </div>
        </div>
        <select
          value={range}
          onChange={(event) => setRange(event.target.value as RangeKey)}
          className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-600 outline-none focus:border-blue-400"
          aria-label="Chart time range"
        >
          {RANGES.map((option) => (
            <option key={option.key} value={option.key}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex justify-end gap-5 pb-3 text-xs text-slate-400">
        <span className="inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-slate-300" />
          {rangeInfo.previous}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-blue-500" />
          {rangeInfo.current}
        </span>
      </div>

      <div className="h-72 overflow-hidden rounded-md">
        <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="h-full w-full" role="img" aria-label={`Orders over time, ${rangeInfo.label.toLowerCase()}`}>
          {chart.ticks.map((tick) => (
            <g key={tick}>
              <line x1={PLOT_LEFT} x2={PLOT_RIGHT} y1={chart.y(tick)} y2={chart.y(tick)} stroke="#edf2f7" strokeDasharray="4 6" />
              <text x={PLOT_LEFT - 10} y={chart.y(tick) + 4} textAnchor="end" className="fill-slate-400 text-[11px]">
                {Number.isInteger(tick) ? tick : tick.toFixed(1)}
              </text>
            </g>
          ))}
          <path d={chart.previousPath} fill="none" stroke="#d8e2ef" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d={chart.currentPath} fill="none" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          {chart.buckets.map((bucket, index) => (
            <g key={bucket.start}>
              <circle cx={chart.x(index)} cy={chart.y(chart.current[index])} r={chart.buckets.length > 12 ? 3 : 4} fill="#2563eb">
                <title>{`${bucket.title}: ${chart.current[index]} (${rangeInfo.previous.toLowerCase()}: ${chart.previous[index]})`}</title>
              </circle>
              {(chart.buckets.length - 1 - index) % chart.labelEvery === 0 ? (
                <text x={chart.x(index)} y={VIEW_H - 14} textAnchor="middle" className="fill-slate-400 text-[11px]">
                  {bucket.label}
                </text>
              ) : null}
            </g>
          ))}
        </svg>
      </div>
    </article>
  )
}
