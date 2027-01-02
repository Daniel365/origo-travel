import * as React from "react"
import { cn } from "cn"

const variantClass = {
  default: "border-border bg-card text-card-foreground",
  destructive:
    "border-destructive/30 bg-destructive/5 text-destructive dark:border-destructive/40 dark:bg-destructive/10 [&>svg]:text-destructive",
  warning:
    "border-amber-500/30 bg-amber-500/5 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300 [&>svg]:text-amber-600 dark:[&>svg]:text-amber-400",
  info:
    "border-sky-500/30 bg-sky-500/5 text-sky-800 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300 [&>svg]:text-sky-600 dark:[&>svg]:text-sky-400",
  success:
    "border-emerald-500/30 bg-emerald-500/5 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300 [&>svg]:text-emerald-600 dark:[&>svg]:text-emerald-400",
} as const

export type AlertVariant = keyof typeof variantClass

function Alert({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & { variant?: AlertVariant }) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(
        "grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-lg border px-3 py-2.5 text-sm has-[>svg]:grid-cols-[1rem_1fr] has-[>svg]:gap-x-2.5 [&>svg]:size-4 [&>svg]:translate-y-0.5 [&>svg]:text-current",
        variantClass[variant],
        className
      )}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn("col-start-2 line-clamp-1 min-h-4 font-medium tracking-tight", className)}
      {...props}
    />
  )
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "col-start-2 grid justify-items-start gap-1 text-xs text-muted-foreground [&_p]:leading-relaxed",
        className
      )}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription }
