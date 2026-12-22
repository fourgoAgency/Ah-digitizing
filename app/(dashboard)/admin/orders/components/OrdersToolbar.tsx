"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

// Status options must match the labels each tab actually renders, otherwise picking them always shows an empty table.
// Shop Orders has two statuses per row (payment + order), so its values are prefixed with the field they filter.
const shopOrderStatusGroups = [
  { label: "Payment", options: ["payment:Pending", "payment:Paid", "payment:Received"] },
  { label: "Order", options: ["order:Ready", "order:Shipped", "order:Received"] },
] as const;
const quoteStatusOptions = ["Pending", "Assigned to Designer", "Received", "Edit", "Completed"] as const;
const turnaroundOptions = ["all", "Standard", "Rush", "Super Rush"] as const;
const turnaroundFilterPaths = ["/admin/orders/get-quote", "/admin/orders/get-free-quote"];

export function OrdersToolbar() {
  // Re-mount when ?q= changes (e.g. from the header search) so the input shows the new term.
  const searchParams = useSearchParams();
  return <OrdersToolbarInner key={searchParams.get("q") || ""} />;
}

function OrdersToolbarInner() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [value, setValue] = useState(searchParams.get("q") || "");
  const isQuotePath = turnaroundFilterPaths.includes(pathname);

  function updateQuery(key: string, nextValue: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextValue && nextValue !== "all") params.set(key, nextValue);
    else params.delete(key);
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-md bg-white p-3 shadow-sm ring-1 ring-slate-100">
      <select value={searchParams.get("status") || "all"} onChange={(event) => updateQuery("status", event.target.value)} className="h-10 rounded border border-slate-200 bg-white px-3 text-sm text-slate-500 outline-none focus:border-blue-500" aria-label="Filter by status">
        <option value="all">All statuses</option>
        {isQuotePath
          ? quoteStatusOptions.map((option) => <option key={option} value={option}>{option}</option>)
          : shopOrderStatusGroups.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map((option) => <option key={option} value={option}>{option.split(":")[1]}</option>)}
              </optgroup>
            ))}
      </select>
      {isQuotePath ? (
        <select value={searchParams.get("turnaround") || "all"} onChange={(event) => updateQuery("turnaround", event.target.value)} className="h-10 rounded border border-slate-200 bg-white px-3 text-sm text-slate-500 outline-none focus:border-blue-500" aria-label="Filter by turnaround">
          {turnaroundOptions.map((option) => <option key={option} value={option}>{option === "all" ? "All turnarounds" : option}</option>)}
        </select>
      ) : null}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" />
        <input value={value} onChange={(event) => setValue(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") updateQuery("q", value.trim()); }} placeholder="Search order ID or customer..." className="h-10 w-80 max-w-full rounded border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-700 outline-none focus:border-blue-500" />
      </div>
      <button type="button" onClick={() => updateQuery("q", value.trim())} className="h-10 rounded bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700">Search</button>
    </div>
  );
}