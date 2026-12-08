export interface ApprovalCopy {
  en: string
  zh: string
}

/** Keep page and tool values on one line in the host's approval heading. */
export function approvalText(value: string, limit = 100): string {
  const text = value.replace(/\s+/gu, ' ').trim()
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text
}
