"use client"

import * as React from "react"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { Loader2, XIcon } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"

/**
 * 右侧侧边栏外壳（全站统一实现，对齐 meta-tactics `SideDrawer.vue` 与 shadcn Sheet 语义）：
 * - open / onOpenChange / title / description / footer / headerExtra / children 一套口径
 * - 预设宽度 size：xs 360 / sm 420 / md 560 / lg 720 / xl 920 / full 满屏，或显式 width
 * - closable=false 时同时关闭 X、Esc 与点遮罩关闭
 * - elevated：叠在其它抽屉或弹窗之上时提高层级（仍低于 confirmProvider 的 elevated Modal z-[90]/[100]）
 */
export type DrawerSize = "xs" | "sm" | "md" | "lg" | "xl" | "full"

const SIZE_PX: Record<Exclude<DrawerSize, "full">, number> = {
  xs: 360,
  sm: 420,
  md: 560,
  lg: 720,
  xl: 920,
}

export interface DrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title?: React.ReactNode
  description?: React.ReactNode
  size?: DrawerSize
  /** 显式宽度：数字按 px 处理，字符串按 CSS 长度处理；优先级高于 size */
  width?: number | string
  closable?: boolean
  elevated?: boolean
  loading?: boolean
  /** 内容区默认内边距（px-4 py-4），传 false 由调用方自己排版 */
  padded?: boolean
  bodyClassName?: string
  headerExtra?: React.ReactNode
  footer?: React.ReactNode
  footerClassName?: string
  className?: string
  children?: React.ReactNode
}

function Drawer({
  open,
  onOpenChange,
  title,
  description,
  size = "md",
  width,
  closable = true,
  elevated = false,
  loading = false,
  padded = true,
  bodyClassName,
  headerExtra,
  footer,
  footerClassName,
  className,
  children,
}: DrawerProps) {
  const resolvedWidth: number | string =
    width !== undefined ? width : size === "full" ? "100vw" : SIZE_PX[size]

  return (
    <DrawerPrimitive.Root
      open={open}
      swipeDirection="right"
      modal
      disablePointerDismissal={!closable}
      onOpenChange={(next, details) => {
        if (!closable && !next) {
          details.cancel()
          return
        }
        onOpenChange(next)
      }}
    >
      <DrawerPrimitive.Portal>
        <DrawerPrimitive.Backdrop
          data-slot="drawer-overlay"
          className={cn(
            "fixed inset-0 isolate z-50 bg-black/30 supports-backdrop-filter:backdrop-blur-[2px]",
            "transition-opacity duration-150 ease-out data-starting-style:opacity-0 data-ending-style:opacity-0",
            elevated && "z-[80]",
          )}
        />
        <DrawerPrimitive.Viewport
          data-slot="drawer-viewport"
          className={cn("fixed inset-0 z-50 flex items-stretch justify-end", elevated && "z-[85]")}
        >
          <DrawerPrimitive.Popup
            data-slot="drawer-popup"
            style={{ width: resolvedWidth, maxWidth: "100vw" }}
            className={cn(
              "flex h-full flex-col border-l border-border bg-popover text-sm text-popover-foreground shadow-2xl outline-none",
              "touch-auto overscroll-contain transition-transform duration-200 ease-out",
              "[transform:translateX(var(--drawer-swipe-movement-x,0px))]",
              "data-starting-style:[transform:translateX(100%)] data-ending-style:[transform:translateX(100%)]",
              className,
            )}
          >
            <DrawerPrimitive.Content className="flex min-h-0 flex-1 flex-col">
              <header
                data-slot="drawer-header"
                className="flex shrink-0 items-start gap-3 border-b border-border px-4 py-3.5"
              >
                <div className="grid min-w-0 flex-1 gap-1">
                  {title ? (
                    <DrawerPrimitive.Title className="text-base font-semibold leading-snug break-words">
                      {title}
                    </DrawerPrimitive.Title>
                  ) : (
                    <DrawerPrimitive.Title className="sr-only">详情</DrawerPrimitive.Title>
                  )}
                  {description && (
                    <DrawerPrimitive.Description className="text-xs leading-relaxed text-muted-foreground break-words">
                      {description}
                    </DrawerPrimitive.Description>
                  )}
                </div>
                {headerExtra}
                {closable && (
                  <DrawerPrimitive.Close
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="-mr-1 -mt-0.5"
                        aria-label="关闭"
                      />
                    }
                  >
                    <XIcon />
                  </DrawerPrimitive.Close>
                )}
              </header>

              <div
                data-slot="drawer-body"
                className={cn(
                  "relative min-h-0 flex-1 overflow-y-auto overscroll-contain",
                  padded && "px-4 py-4",
                  bodyClassName,
                )}
              >
                {children}
                {loading && (
                  <div className="absolute inset-0 grid place-items-center bg-popover/70 backdrop-blur-[1px]">
                    <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden="true" />
                  </div>
                )}
              </div>

              {footer !== undefined && (
                <footer
                  data-slot="drawer-footer"
                  className={cn(
                    "flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border bg-muted/30 px-4 py-3",
                    footerClassName,
                  )}
                >
                  {footer}
                </footer>
              )}
            </DrawerPrimitive.Content>
          </DrawerPrimitive.Popup>
        </DrawerPrimitive.Viewport>
      </DrawerPrimitive.Portal>
    </DrawerPrimitive.Root>
  )
}

const SideDrawer = Drawer

export { Drawer, SideDrawer }
