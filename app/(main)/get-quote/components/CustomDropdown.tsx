"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

type CustomDropdownProps = {
  placeholder: string;
  options: string[];
  value: string;
  id?: string;
  disabled?: boolean;
  /** When true the user may type a custom value; typing also filters the option list. */
  allowTyping?: boolean;
  onSelectAction: (value: string) => void;
};

export function CustomDropdown({
  placeholder,
  options,
  value,
  id,
  disabled,
  allowTyping = true,
  onSelectAction,
}: CustomDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [prevValue, setPrevValue] = useState(value);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const canType = !disabled && allowTyping;

  // Keep the text in sync when the value changes from outside (option picked, URL prefill, form reset).
  if (value !== prevValue) {
    setPrevValue(value);
    if ((value && value !== query.trim()) || (!value && !focused)) setQuery("");
  }

  const inputValue = query !== "" ? query : value;

  const filteredOptions = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!canType || !term) return options;
    return options.filter((option) => option.toLowerCase().includes(term));
  }, [canType, options, query]);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  function openList() {
    if (disabled) return;
    const selectedIndex = filteredOptions.indexOf(value);
    setHighlight(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  }

  function selectOption(option: string) {
    onSelectAction(option);
    setQuery("");
    setOpen(false);
  }

  function commitTypedValue() {
    if (!canType) return;
    const typed = query.trim();
    if (!typed) return;
    // Prefer the matching option's exact spelling (e.g. "according to logo" -> "According to Logo").
    const exact = options.find((option) => option.toLowerCase() === typed.toLowerCase());
    onSelectAction(exact ?? typed);
    setQuery(exact ?? typed);
  }

  return (
    <div ref={wrapperRef} className="relative">
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete={canType ? "list" : "none"}
        className={`input h-12 pr-12 ${canType ? "" : "cursor-pointer"}`}
        placeholder={placeholder}
        value={inputValue}
        disabled={disabled}
        readOnly={!canType}
        onFocus={() => setFocused(true)}
        onClick={() => {
          if (disabled) return;
          if (open) setOpen(false);
          else openList();
        }}
        onChange={(event) => {
          if (!canType) return;
          if (value) onSelectAction("");
          setQuery(event.target.value);
          setHighlight(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) {
              openList();
              return;
            }
            const step = event.key === "ArrowDown" ? 1 : -1;
            const count = filteredOptions.length;
            if (count > 0) setHighlight((current) => (current + step + count) % count);
            return;
          }
          if (event.key === "Enter") {
            event.preventDefault();
            if (open && highlight >= 0 && filteredOptions[highlight]) {
              selectOption(filteredOptions[highlight]);
            } else if (canType) {
              commitTypedValue();
              setOpen(false);
            } else {
              openList();
            }
            return;
          }
          if (event.key === "Escape") {
            setOpen(false);
            return;
          }
          if (event.key === "Tab") setOpen(false);
        }}
        onBlur={() => {
          setFocused(false);
          commitTypedValue();
          setOpen(false);
        }}
      />
      <button
        type="button"
        disabled={disabled}
        aria-label="Toggle options"
        tabIndex={-1}
        className="absolute inset-y-0 cursor-pointer right-0 inline-flex w-10 items-center justify-center rounded-r-md border-l border-gray-300 text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:bg-gray-100"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => (open ? setOpen(false) : openList())}
      >
        <ChevronDown size={16} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && !disabled && (
        <ul id={listId} role="listbox" className="absolute left-0 top-full z-120 mt-1 max-h-80 w-full overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg">
          {filteredOptions.map((option, index) => (
            <li key={option} role="option" aria-selected={option === value}>
              <button
                type="button"
                tabIndex={-1}
                className={`w-full px-3 py-2 text-left cursor-pointer text-sm text-gray-700 ${
                  index === highlight ? "bg-slate-100" : "hover:bg-slate-100"
                } ${option === value ? "font-semibold" : ""}`}
                // Keep focus in the input so its blur doesn't close the list before the click lands.
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setHighlight(index)}
                onClick={() => selectOption(option)}
              >
                {option}
              </button>
            </li>
          ))}
          {filteredOptions.length === 0 && (
            <li className="px-3 py-2 text-sm text-gray-500">
              {canType && query.trim() ? `Press Enter to use "${query.trim()}"` : "No options found."}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
