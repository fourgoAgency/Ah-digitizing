"use client"

import { useState } from "react"
import { useSearchParams } from "next/navigation"

// Search box state that starts from ?q= and follows it when the URL changes
// (e.g. picking a result in the header search while already on this page).
export function useUrlSearchQuery() {
  const urlQuery = useSearchParams().get("q") || ""
  const [value, setValue] = useState(urlQuery)
  const [lastUrlQuery, setLastUrlQuery] = useState(urlQuery)

  if (urlQuery !== lastUrlQuery) {
    setLastUrlQuery(urlQuery)
    setValue(urlQuery)
  }

  return [value, setValue] as const
}
