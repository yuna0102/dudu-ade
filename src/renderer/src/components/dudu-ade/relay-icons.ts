import {
  Bot,
  Brain,
  Bug,
  Check,
  Code2,
  Crown,
  FileText,
  Flag,
  Palette,
  PenTool,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  TestTube2,
  type LucideIcon
} from 'lucide-react'

/** Icons a flow node can wear; stored by name so the board file stays plain JSON. */
export const RELAY_ICONS: Record<string, LucideIcon> = {
  flag: Flag,
  crown: Crown,
  bot: Bot,
  brain: Brain,
  search: Search,
  code: Code2,
  test: TestTube2,
  shield: ShieldCheck,
  bug: Bug,
  pen: PenTool,
  palette: Palette,
  file: FileText,
  rocket: Rocket,
  sparkles: Sparkles,
  check: Check
}

export const iconOf = (name: string | undefined, fallback: string): LucideIcon =>
  RELAY_ICONS[name ?? ''] ?? RELAY_ICONS[fallback]
