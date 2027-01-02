"use client"

import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { Eye, EyeOff, Search, X } from "lucide-react"
import { cn } from "cn"
import { t } from "@/i18n"

/**
 * 全能输入框（对齐 meta-tactics-media 元弈全能输入框 v1.0.0）：
 * - preset="password" / type="password"：默认带小眼睛、不带清空
 * - preset="search"：默认带放大镜与清空
 * - 动作序：清空 → 小眼睛 → suffix；disabled / readOnly 隐藏全部动作
 * - 密码默认 Esc 不清、失焦不自动隐藏；不挂载 voice/ai（后台无转写鉴权与记账）
 */
const LAYOUT_RE =
  /^(?:(?:sm|md|lg|xl):)?(?:w-|min-w-|max-w-|flex-|basis-|grow|shrink|order-|col-span-|row-span-|m[trblxy]?-|inline-flex$|inline-block$|block$)/

export interface InputProps extends Omit<React.ComponentProps<"input">, "size" | "prefix"> {
  /** 预设：password / search */
  preset?: "password" | "search"
  size?: "sm" | "md" | "lg"
  clearable?: boolean
  revealable?: boolean
  showCount?: boolean
  clearOnEsc?: boolean
  hideOnBlur?: boolean
  invalid?: boolean
  prefix?: React.ReactNode
  suffix?: React.ReactNode
  onClear?: () => void
}

function Input({
  className,
  type,
  preset,
  size = "md",
  clearable,
  revealable,
  showCount = false,
  clearOnEsc = false,
  hideOnBlur = false,
  invalid = false,
  prefix,
  suffix,
  value,
  defaultValue,
  disabled,
  readOnly,
  maxLength,
  onChange,
  onClear,
  onBlur,
  onKeyDown,
  onCompositionStart,
  onCompositionEnd,
  ref,
  ...props
}: InputProps) {
  const innerRef = React.useRef<HTMLInputElement | null>(null)
  const composing = React.useRef(false)
  const pendingSelection = React.useRef<{ start: number | null; end: number | null } | null>(null)
  const [revealed, setRevealed] = React.useState(false)
  const [uncontrolledValue, setUncontrolledValue] = React.useState(() => String(defaultValue ?? ""))

  const isControlled = value !== undefined
  const currentValue = isControlled ? String(value ?? "") : uncontrolledValue
  const inert = Boolean(disabled || readOnly)
  const baseType =
    type ?? (preset === "password" ? "password" : preset === "search" ? "search" : "text")
  const isPassword = baseType === "password" || preset === "password"
  const isSearchPreset = preset === "search" || baseType === "search"
  const clearableEnabled = !inert && (clearable ?? isSearchPreset)
  const revealableEnabled = !inert && (revealable ?? isPassword)
  const hasPrefix = Boolean(prefix) || isSearchPreset
  const slotsCount =
    (clearableEnabled ? 1 : 0) + (revealableEnabled ? 1 : 0) + (suffix ? 1 : 0)
  const effectiveType = revealableEnabled
    ? revealed
      ? "text"
      : "password"
    : isPassword && revealed
      ? "text"
      : baseType
  const clearVisible = clearableEnabled && currentValue !== ""
  const showActionBar =
    !inert && (clearableEnabled || revealableEnabled || showCount || Boolean(suffix))

  const layoutClass = (className ?? "")
    .split(/\s+/)
    .filter((token) => token && LAYOUT_RE.test(token))
    .join(" ")
  const fieldClass = (className ?? "")
    .split(/\s+/)
    .filter((token) => token && !LAYOUT_RE.test(token))
    .join(" ")

  const sizeClass = { sm: "h-7", md: "h-8", lg: "h-9" }[size] ?? "h-8"
  const inputStyle: React.CSSProperties = {}
  if (slotsCount || showCount) {
    inputStyle.paddingRight = `${slotsCount * 28 + (showCount ? 52 : 0) + 6}px`
  }
  if (hasPrefix) {
    inputStyle.paddingLeft = "30px"
  }

  const setRefs = React.useCallback(
    (node: HTMLElement | null) => {
      const input = node as HTMLInputElement | null
      innerRef.current = input
      if (typeof ref === "function") {
        ref(input)
      } else if (ref) {
        (ref as React.MutableRefObject<HTMLInputElement | null>).current = input
      }
    },
    [ref],
  )

  React.useLayoutEffect(() => {
    const pending = pendingSelection.current
    if (!pending) return
    pendingSelection.current = null
    const input = innerRef.current
    if (!input) return
    input.focus({ preventScroll: true })
    if (pending.start !== null && pending.end !== null) {
      try {
        input.setSelectionRange(pending.start, pending.end)
      } catch {
        /* 忽略不支持选区的类型 */
      }
    }
  }, [revealed])

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    if (!isControlled) setUncontrolledValue(event.target.value)
    onChange?.(event)
  }

  function clear() {
    if (composing.current) return
    const input = innerRef.current
    if (!isControlled) setUncontrolledValue("")
    if (input) {
      // 绕过 React 的 value tracker，让受控输入框也能触发 onChange
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set
      setter?.call(input, "")
      input.dispatchEvent(new Event("input", { bubbles: true }))
      input.focus({ preventScroll: true })
      try {
        input.setSelectionRange(0, 0)
      } catch {
        /* 忽略 */
      }
    }
    onClear?.()
  }

  function toggleReveal() {
    const input = innerRef.current
    pendingSelection.current = {
      start: input?.selectionStart ?? null,
      end: input?.selectionEnd ?? null,
    }
    setRevealed((prev) => !prev)
  }

  return (
    <div className={cn("relative min-w-0", layoutClass)}>
      {hasPrefix && (
        <span
          className="pointer-events-none absolute top-1/2 left-2.5 z-10 flex -translate-y-1/2 items-center text-muted-foreground"
          aria-hidden="true"
        >
          {prefix ?? (isSearchPreset && <Search className="size-3.5" />)}
        </span>
      )}
      <InputPrimitive
        ref={setRefs}
        type={effectiveType}
        data-slot="input"
        disabled={disabled}
        readOnly={readOnly}
        maxLength={maxLength}
        aria-invalid={invalid || props["aria-invalid"] || undefined}
        style={inputStyle}
        className={cn(
          "flex w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden",
          sizeClass,
          fieldClass,
        )}
        value={value}
        defaultValue={defaultValue}
        onChange={handleChange}
        onBlur={(event) => {
          if (hideOnBlur) setRevealed(false)
          onBlur?.(event)
        }}
        onKeyDown={(event) => {
          if (
            clearOnEsc &&
            event.key === "Escape" &&
            !composing.current &&
            currentValue !== ""
          ) {
            event.preventDefault()
            event.stopPropagation()
            clear()
          }
          onKeyDown?.(event)
        }}
        onCompositionStart={(event) => {
          composing.current = true
          event.currentTarget.dataset.composing = "1"
          onCompositionStart?.(event)
        }}
        onCompositionEnd={(event) => {
          composing.current = false
          delete event.currentTarget.dataset.composing
          onCompositionEnd?.(event)
        }}
        {...props}
      />
      {showActionBar && (
        <span
          className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center gap-0.5"
          onPointerDown={(event) => event.stopPropagation()}
        >
          {showCount && (
            <span className="px-1 text-[11px] tabular-nums text-muted-foreground" aria-hidden="true">
              {currentValue.length}
              {maxLength !== undefined ? `/${maxLength}` : ""}
            </span>
          )}
          {clearVisible && (
            <button
              type="button"
              tabIndex={-1}
              aria-label={t("common.clear")}
              title={t("common.clear")}
              className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onPointerDown={(event) => event.preventDefault()}
              onClick={clear}
            >
              <X className="size-3.5" />
            </button>
          )}
          {revealableEnabled && (
            <button
              type="button"
              tabIndex={-1}
              aria-label={revealed ? t("common.hidePassword") : t("common.showPassword")}
              aria-pressed={revealed}
              title={revealed ? t("common.hidePassword") : t("common.showPassword")}
              className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onPointerDown={(event) => event.preventDefault()}
              onClick={toggleReveal}
            >
              {revealed ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </button>
          )}
          {suffix}
        </span>
      )}
    </div>
  )
}

export { Input }
