"use client"

import { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Search } from "lucide-react"
import { getDocuments } from "@/lib/firebase"

type SearchEntry = {
  key: string
  type: string
  title: string
  subtitle: string
  href: string
  haystack: string
}

type Doc = Record<string, unknown> & { id: string }

const MAX_RESULTS = 5
const REFRESH_AFTER_MS = 60_000

function str(doc: Doc, keys: string[]) {
  for (const key of keys) {
    const value = doc[key]
    if (typeof value === "string" && value.trim()) return value.trim()
    if (typeof value === "number") return String(value)
  }
  return ""
}

function withQuery(path: string, term: string) {
  return term ? `${path}?q=${encodeURIComponent(term)}` : path
}

// Each source: which collection to read, and how one document becomes a search entry.
// href carries ?q= so the destination page opens already filtered to that item.
const sources: Array<{ collection: string; toEntry: (doc: Doc) => Omit<SearchEntry, "key" | "haystack"> & { extra?: string } }> = [
  {
    collection: "orders",
    toEntry: (doc) => {
      const orderNo = str(doc, ["orderNo", "orderNumber"])
      const customer = str(doc, ["customerName", "name"])
      const email = str(doc, ["customerEmail", "email"])
      return {
        type: "Shop Order",
        title: `#${orderNo || doc.id}${customer ? ` · ${customer}` : ""}`,
        subtitle: email,
        href: withQuery("/admin/orders", orderNo || email),
        extra: str(doc, ["paymentMethod"]),
      }
    },
  },
  {
    collection: "quotes",
    toEntry: (doc) => {
      const orderNo = str(doc, ["orderNumber"])
      const customer = str(doc, ["fullName", "name"])
      return {
        type: "Quote",
        title: `${orderNo || "Quote"}${customer ? ` · ${customer}` : ""}`,
        subtitle: str(doc, ["email"]),
        href: withQuery("/admin/orders/get-quote", orderNo || customer),
      }
    },
  },
  {
    collection: "quoteRequests",
    toEntry: (doc) => {
      const orderNo = str(doc, ["orderNumber"])
      const customer = str(doc, ["fullName", "name"])
      return {
        type: "Free Quote",
        title: `${orderNo || "Free quote"}${customer ? ` · ${customer}` : ""}`,
        subtitle: str(doc, ["email"]),
        href: withQuery("/admin/orders/get-free-quote", orderNo || customer),
      }
    },
  },
  {
    collection: "products",
    toEntry: (doc) => {
      const title = str(doc, ["title", "name"]) || "Untitled product"
      return { type: "Product", title, subtitle: str(doc, ["slug", "category"]), href: withQuery("/admin/products", title) }
    },
  },
  {
    collection: "blogs",
    toEntry: (doc) => {
      const title = str(doc, ["title"]) || "Untitled blog"
      return { type: "Blog", title, subtitle: str(doc, ["author", "category"]), href: withQuery("/admin/blog", title) }
    },
  },
  {
    collection: "category",
    toEntry: (doc) => ({
      type: "Category",
      title: str(doc, ["label", "name", "title"]) || "Untitled category",
      subtitle: str(doc, ["slug"]),
      href: "/admin/categories",
    }),
  },
  {
    collection: "coupons",
    toEntry: (doc) => {
      const code = str(doc, ["code", "name", "title"]) || "Coupon"
      return { type: "Coupon", title: code, subtitle: str(doc, ["type", "discountValue"]), href: withQuery("/admin/coupons", code) }
    },
  },
]

async function loadEntries(): Promise<SearchEntry[]> {
  const lists = await Promise.all(
    sources.map(async (source) => {
      try {
        const docs = await getDocuments<Record<string, unknown>>(source.collection)
        return docs.map((doc) => {
          const { extra, ...entry } = source.toEntry(doc as Doc)
          return {
            ...entry,
            key: `${source.collection}/${doc.id}`,
            haystack: [entry.type, entry.title, entry.subtitle, extra].join(" ").toLowerCase(),
          }
        })
      } catch {
        return []
      }
    })
  )
  return lists.flat()
}

export default function AdminGlobalSearch() {
  const router = useRouter()
  const containerRef = useRef<HTMLDivElement>(null)
  const loadedAtRef = useRef(0)
  const [term, setTerm] = useState("")
  const [entries, setEntries] = useState<SearchEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(0)

  async function ensureLoaded() {
    if (loading || Date.now() - loadedAtRef.current < REFRESH_AFTER_MS) return
    setLoading(true)
    try {
      setEntries(await loadEntries())
      loadedAtRef.current = Date.now()
    } finally {
      setLoading(false)
    }
  }

  const results = useMemo(() => {
    const words = term.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (words.length === 0) return []
    return entries.filter((entry) => words.every((word) => entry.haystack.includes(word))).slice(0, MAX_RESULTS)
  }, [entries, term])

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  function go(entry: SearchEntry) {
    setOpen(false)
    setTerm("")
    router.push(entry.href)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setHighlight((current) => Math.min(current + 1, results.length - 1))
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setHighlight((current) => Math.max(current - 1, 0))
    } else if (event.key === "Enter") {
      event.preventDefault()
      const entry = results[highlight] ?? results[0]
      if (entry) go(entry)
    } else if (event.key === "Escape") {
      setOpen(false)
    }
  }

  const showDropdown = open && term.trim().length > 0

  return (
    <div ref={containerRef} className="relative w-40 sm:w-64 md:w-80">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={term}
        onFocus={() => {
          setOpen(true)
          void ensureLoaded()
        }}
        onChange={(event) => {
          setTerm(event.target.value)
          setHighlight(0)
          setOpen(true)
        }}
        onKeyDown={handleKeyDown}
        placeholder="Search everything..."
        aria-label="Search orders, quotes, products, blogs, categories and coupons"
        className="h-9 w-full rounded-md border border-slate-200 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
      />

      {showDropdown ? (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg">
          {results.length > 0 ? (
            <ul>
              {results.map((entry, index) => (
                <li key={entry.key}>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => go(entry)}
                    onMouseEnter={() => setHighlight(index)}
                    className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left ${index === highlight ? "bg-primary text-white" : "text-slate-800"}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{entry.title}</span>
                      {entry.subtitle ? (
                        <span className={`block truncate text-xs ${index === highlight ? "text-white/80" : "text-slate-500"}`}>{entry.subtitle}</span>
                      ) : null}
                    </span>
                    <span className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${index === highlight ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}>
                      {entry.type}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 py-3 text-sm text-slate-500">{loading ? "Loading..." : "No matches found."}</p>
          )}
        </div>
      ) : null}
    </div>
  )
}
