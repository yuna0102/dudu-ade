import type { AgentInstructionFile } from '../../../../shared/dudu-ade-terminal-models'

export type SkillEntry = { name: string; description: string }

const words = (text: string): Set<string> =>
  new Set(
    text
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      // Korean particles hang off nouns; the first two syllables are enough to match "디자인을" with "디자인".
      .map((word) => (/^[가-힣]{3,}$/.test(word) ? word.slice(0, 3) : word))
      .filter((word) => word.length >= 2)
  )

/** Skills whose name or description share the most words with the work, best first; skills already in use are left out. */
export function suggestSkills(
  work: string,
  skills: readonly SkillEntry[],
  used: readonly string[] = [],
  limit = 3
): SkillEntry[] {
  const want = words(work)
  return skills
    .filter((skill) => !used.includes(skill.name))
    .map((skill) => {
      const have = words(`${skill.name.replace(/-/g, ' ')} ${skill.description}`)
      return { skill, score: [...want].filter((word) => have.has(word)).length }
    })
    .filter((entry) => entry.score > 0)
    .toSorted((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.skill)
}

let cached: Promise<SkillEntry[]> | null = null

/** The user's skills (name and description), read once per app run. */
export function loadSkills(): Promise<SkillEntry[]> {
  cached ??= Promise.resolve(window.api.shell.duduAdeAgentSkills?.())
    .then((files: AgentInstructionFile[] | undefined) =>
      (files ?? []).map((file) => ({ name: file.label, description: file.description ?? '' }))
    )
    .catch(() => {
      cached = null
      return []
    })
  return cached
}
