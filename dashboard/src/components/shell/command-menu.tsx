import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react"
import { views, type ViewId } from "@/components/shell/nav"

type Command = { label: string; hint: string; run: () => void }

function focusable(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>("input, button")].filter(
    (node) => !node.hasAttribute("disabled"),
  )
}

export function CommandMenu({
  open,
  onOpenChange,
  onView,
  onCopyBaseUrl,
  onLock,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onView: (view: ViewId) => void
  onCopyBaseUrl: () => void
  onLock: () => void
}) {
  const [query, setQuery] = useState("")
  const [cursor, setCursor] = useState(0)
  const panelRef = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const wasOpen = useRef(false)
  if (open && !wasOpen.current) {
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
  }
  wasOpen.current = open

  const commands = useMemo<Command[]>(() => [
    ...views.map((item) => ({
      label: `Go to ${item.label}`,
      hint: "Section",
      run: () => onView(item.id),
    })),
    { label: "Copy base URL", hint: "Gateway", run: onCopyBaseUrl },
    { label: "Lock dashboard", hint: "Session", run: onLock },
  ], [onCopyBaseUrl, onLock, onView])

  const found = commands.filter((item) => item.label.toLowerCase().includes(query.trim().toLowerCase()))

  useEffect(() => {
    if (open) return
    setQuery("")
    setCursor(0)
    previousFocus.current?.focus()
  }, [open])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        onOpenChange(!open)
      }
      if (event.key === "Escape") onOpenChange(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onOpenChange, open])

  if (!open) return null

  function run(index: number) {
    const command = found[index]
    if (!command) return
    onOpenChange(false)
    window.setTimeout(command.run, 40)
  }

  function trapTab(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab" || !panelRef.current) return
    const nodes = focusable(panelRef.current)
    if (nodes.length === 0) return
    const first = nodes[0]
    const last = nodes[nodes.length - 1]
    const active = document.activeElement
    if (event.shiftKey && active === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 grid place-items-start justify-items-center bg-black/50 px-4 pt-[12vh]"
      onClick={() => onOpenChange(false)}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="command-title"
        className="command-panel w-full max-w-lg overflow-hidden rounded-[20px] bg-[#1b231d] shadow-[inset_0_0_0_1px_#eef4ee24]"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={trapTab}
      >
        <h2 id="command-title" className="sr-only">
          Search commands
        </h2>
        <label htmlFor="command-query" className="sr-only">
          Search commands
        </label>
        <input
          id="command-query"
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setCursor(0)
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault()
              setCursor((value) => Math.min(found.length - 1, value + 1))
            } else if (event.key === "ArrowUp") {
              event.preventDefault()
              setCursor((value) => Math.max(0, value - 1))
            } else if (event.key === "Enter") {
              event.preventDefault()
              run(cursor)
            }
          }}
          placeholder="Jump to a section or run an action"
          className="w-full border-b border-white/10 bg-transparent px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        />
        <div className="grid max-h-80 overflow-auto p-2">
          {found.length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">No matching command.</p>
          ) : (
            found.map((item, index) => (
              <button
                key={item.label}
                type="button"
                aria-label={item.label}
                aria-describedby={`command-hint-${index}`}
                className={`command-item flex items-center justify-between rounded-xl px-3 py-2 text-left text-sm ${index === cursor ? "bg-white/8" : ""}`}
                onMouseEnter={() => setCursor(index)}
                onClick={() => run(index)}
              >
                <span>{item.label}</span>
                <span id={`command-hint-${index}`} className="text-xs text-muted-foreground">
                  {item.hint}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
