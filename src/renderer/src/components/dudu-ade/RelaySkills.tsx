import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { sendToCard } from './board-link-send'
import type { BoardTerminal } from './board-terminal-listing'
import { loadSkills, suggestSkills, type SkillEntry } from './skill-suggest'

/** Skills a node's window used, and skills from the user's set that fit its work; a suggestion is sent to the window on click. */
export function RelaySkills({
  work,
  used,
  terminal,
  canSend
}: {
  work: string
  used: string[]
  terminal: BoardTerminal | undefined
  /** Claude and Antigravity windows run skills. */
  canSend: boolean
}): React.JSX.Element {
  const [skills, setSkills] = useState<SkillEntry[]>([])
  useEffect(() => {
    void loadSkills().then(setSkills)
  }, [])
  const suggested = suggestSkills(work, skills, used)
  const send = (name: string): void => {
    if (!terminal) {
      return
    }
    void sendToCard(terminal, `${name} 스킬을 참고해서 이어서 진행해 주세요`).then((ok) =>
      toast(ok ? `${name} 스킬을 쓰도록 보냈습니다` : '창에 보내지 못했습니다')
    )
  }
  return (
    <div className="flex flex-col gap-1 border-t border-border pt-1.5 text-2xs">
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-muted-foreground">쓰는 스킬</span>
        {used.length === 0 ? (
          <span className="text-muted-foreground">없음</span>
        ) : (
          used.map((name) => (
            <span key={name} className="rounded-full bg-primary/15 px-1.5 text-primary">
              {name}
            </span>
          ))
        )}
      </div>
      {suggested.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-muted-foreground">추천 스킬</span>
          {suggested.map((skill) => (
            <button
              key={skill.name}
              type="button"
              disabled={!canSend || !terminal}
              onClick={() => send(skill.name)}
              title={
                canSend
                  ? `${skill.description}\n누르면 이 창에 이 스킬을 쓰라고 보냅니다`
                  : '스킬은 Claude 와 Antigravity 창에서 씁니다'
              }
              className="flex items-center gap-0.5 rounded-full border border-dashed border-primary/50 px-1.5 hover:bg-primary/10 disabled:opacity-50"
            >
              <Sparkles className="size-2.5" />
              {skill.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
