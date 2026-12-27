import { useEffect, useRef, useState } from "react"
import { Check, Copy } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"

export function CopyButton({
  value,
  label,
  copiedLabel = "Copied",
  disabled,
  variant = "outline",
  size = "sm",
  iconOnly = false,
}: {
  value: string
  label: string
  copiedLabel?: string
  disabled?: boolean
  variant?: "outline" | "ghost" | "default"
  size?: "sm" | "default"
  iconOnly?: boolean
}) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number>(0)
  const attempt = useRef(0)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  async function copy() {
    const current = ++attempt.current
    try {
      await navigator.clipboard.writeText(value)
      if (current !== attempt.current) return
      setCopied(true)
      toast.success(copiedLabel)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(false), 1600)
    } catch {
      if (current !== attempt.current) return
      setCopied(false)
      toast.error("Could not copy. Select the value and copy it manually.")
    }
  }

  return (
    <Button
      variant={variant}
      size={iconOnly ? "icon-sm" : size}
      onClick={() => void copy()}
      disabled={disabled || !value}
      aria-label={label}
    >
      <span className="copy-glyphs" aria-hidden="true">
        <Copy data-current={copied ? "false" : "true"} />
        <Check data-current={copied ? "true" : "false"} />
      </span>
      {iconOnly ? null : label}
    </Button>
  )
}
