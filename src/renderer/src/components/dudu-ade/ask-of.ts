const REQUEST =
  /(골라|정해|선택해|결정해|알려|답해|확인해|말씀해|승인해|허락해)\s?(주세요|주시면|줘|주십시오)|(할까요|될까요|드릴까요|괜찮을까요|어떨까요|시겠어요|진행할까요)/

/** The question a finished window ended on, or null when its last words ask nothing. */
export function askOf(message: string | null | undefined): string | null {
  const parts = (message ?? '')
    .replace(/```[\s\S]*?(```|$)/g, '')
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)
  const last = parts.at(-1)
  if (!last) {
    return null
  }
  const asks = /[?？][)"'”’*_\s]*$/m.test(last) || REQUEST.test(last)
  return asks ? last.replace(/[*_`#]+/g, '').trim() : null
}
