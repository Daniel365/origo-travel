"use client"

import { useEffect, useState } from "react"
import { Apis } from "@/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { t, tError } from "@/i18n"
import { cn } from "@/lib/utils"

export type EmailCodeType = "bind_email" | "reset_password" | "login"

export interface EmailCodeFieldProps {
  id: string
  label: string
  /** 收件邮箱，随发码请求一起提交 */
  email: string
  type: EmailCodeType
  code: string
  onCodeChange: (code: string) => void
  /** 发码失败或邮箱格式错误时回传，供外层表单统一展示错误 */
  onError?: (message: string | null, rawError?: unknown) => void
  labelRequired?: boolean
  disabled?: boolean
  size?: "sm" | "md" | "lg"
  inputClassName?: string
  buttonClassName?: string
  placeholder?: string
}

const EMAIL_RE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/

/** 邮箱验证码输入 + 发送/重发按钮，统一处理倒计时、发码状态与本地开发码提示。 */
export function EmailCodeField({
  id,
  label,
  email,
  type,
  code,
  onCodeChange,
  onError,
  labelRequired = false,
  disabled = false,
  size,
  inputClassName,
  buttonClassName,
  placeholder,
}: EmailCodeFieldProps) {
  const [cooldown, setCooldown] = useState(0)
  const [sending, setSending] = useState(false)
  const [devCode, setDevCode] = useState<string | null>(null)

  useEffect(() => {
    if (cooldown <= 0) {
      return
    }
    const timer = window.setTimeout(() => setCooldown((prev) => Math.max(0, prev - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  async function sendCode() {
    const normalized = email.trim().toLowerCase()
    if (disabled || sending || cooldown > 0 || !normalized) {
      return
    }
    if (!EMAIL_RE.test(normalized)) {
      onError?.(t("auth.emailInvalid"))
      return
    }
    setSending(true)
    onError?.(null)
    try {
      const result = (await Apis.email.sendCode({ data: { email: normalized, type } })) as unknown as Record<
        string,
        unknown
      >
      if (!result.sent) {
        setDevCode(null)
        onError?.(t("auth.codeSendDisabled"))
        return
      }
      // 后端返回 snake_case（dev_code / expires_in），生成类型却是 camelCase，两者都兼容
      const devCodeRaw = typeof result.dev_code === "string" ? result.dev_code : result.devCode
      const expiresRaw = Number(result.expires_in ?? result.expiresIn ?? 0)
      setDevCode(typeof devCodeRaw === "string" && devCodeRaw ? devCodeRaw : null)
      setCooldown(Number.isFinite(expiresRaw) && expiresRaw > 0 ? Math.min(60, expiresRaw) : 60)
    } catch (err) {
      onError?.(tError({ error: err }), err)
    } finally {
      setSending(false)
    }
  }

  const buttonText = sending
    ? t("auth.sendingCode")
    : cooldown > 0
      ? t("auth.codeResendIn", { seconds: cooldown })
      : t("auth.sendCode")

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} required={labelRequired}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          size={size}
          className={cn("min-w-0 flex-1", inputClassName)}
          placeholder={placeholder ?? t("auth.codePlaceholder")}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          disabled={disabled}
          value={code}
          onChange={(event) => onCodeChange(event.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          className={cn("shrink-0", buttonClassName)}
          disabled={disabled || sending || cooldown > 0 || !email.trim()}
          onClick={() => void sendCode()}
        >
          {buttonText}
        </Button>
      </div>
      {devCode && (
        <p className="text-xs text-muted-foreground">
          {t("auth.devCodeHint", { code: devCode })}
        </p>
      )}
    </div>
  )
}
