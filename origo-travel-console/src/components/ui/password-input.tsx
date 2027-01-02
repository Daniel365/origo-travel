"use client"

import * as React from "react"
import { Input, type InputProps } from "@/components/ui/input"

/**
 * 密码输入预设（对齐 meta-tactics-media PasswordInput）：
 * 小眼睛默认开、默认不带清空；只读展示场景可显式关掉 revealable。
 */
export interface PasswordInputProps extends Omit<InputProps, "type" | "preset"> {
  /** 关掉小眼睛（只读展示场景） */
  revealable?: boolean
}

function PasswordInput({ revealable = true, ...props }: PasswordInputProps) {
  return <Input {...props} preset="password" revealable={revealable} />
}

export { PasswordInput }
