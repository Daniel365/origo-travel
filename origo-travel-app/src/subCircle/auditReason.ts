const REASON_KEYS: Record<string, string> = {
  porn: 'circles.auditReasonPorn',
  violence: 'circles.auditReasonViolence',
  political: 'circles.auditReasonPolitical',
  abuse: 'circles.auditReasonAbuse',
  spam: 'circles.auditReasonSpam',
  other: 'circles.auditReasonOther',
  manual_rejected: 'circles.auditReasonManual',
  audit_unavailable: 'circles.auditReasonUnavailable',
}

/** 将自动审核返回的机器原因转为当前语言的提示文案 */
export function circleAuditReasonText(reason?: string | null): string {
  const key = reason ? REASON_KEYS[reason] : undefined
  return i18nText(key ?? 'circles.auditReasonOther')
}
