import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Mic, Settings, Square, Volume2, VolumeX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store'
import type { TaskPlan } from '../../../../shared/dudu-ade-task-plan'
import { agentBucket } from './board-agent-labels'
import { sendToCard } from './board-link-send'
import { useCommandBar } from './command-bar-store'
import { useDuduAdeStore } from './dudu-ade-store'
import { GlowComposer } from './GlowComposer'
import { memberLabel } from './relay'
import { runTask, taskPrompt } from './task-run'
import { useAttachments } from './use-attachments'
import { useListening } from './use-listening'
import { useSavedState } from './use-saved-state'
import { useTaskPlanner } from './use-task-planner'
import { speakKorean } from './speak-korean'
import { spokenLanguage } from './spoken-language'
import { voiceIntent, type VoiceIntent } from './voice-intent'
import { VoiceCaption } from './VoiceCaption'
import { VoiceSteps, type VoiceTrace } from './VoiceSteps'
import { createSea, type Sea, type SeaMode, type SeaWindow } from './voice-sea'

/** What the user is asked before anything is sent or opened. */
type Ask = { yes: string; onYes: () => Promise<string> | string; edit?: () => void }

const EXAMPLES = [
  '지금 다들 뭐 하고 있어?',
  '결정할 거 있으면 알려 줘',
  '앱 소개 페이지 새로 만들어 줘'
]
const MAX_LIT = 8

/** Voice: say what to do, hear which window takes it, and agree before it is sent. */
export function VoicePanel(): React.JSX.Element {
  const planner = useTaskPlanner()
  const { windows, terminals, meta } = planner
  const [speak, setSpeak] = useSavedState('voice-speak', true)
  const [typed, setTyped] = useState('')
  const attachments = useAttachments()
  const [heard, setHeard] = useState('')
  const [said, setSaid] = useState('')
  const [ask, setAsk] = useState<Ask | null>(null)
  const [mode, setMode] = useState<'idle' | 'think' | 'say'>('idle')
  const [trace, setTrace] = useState<VoiceTrace | null>(null)
  const turn = useRef(0)
  const [lit, setLit] = useState<string[]>([])
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const sea = useRef<Sea | null>(null)
  const quiet = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const say = (text: string, next: Ask | null = null): void => {
    setSaid(text)
    setAsk(next)
    setMode('say')
    clearTimeout(quiet.current)
    quiet.current = setTimeout(() => setMode('idle'), Math.min(7000, 1500 + text.length * 80))
    if (speak) {
      // The sea moves with the words as they are spoken.
      speakKorean(text, () => sea.current?.drop(0.9))
    }
  }
  useEffect(
    () => () => {
      clearTimeout(quiet.current)
      window.speechSynthesis?.cancel()
    },
    []
  )
  const openWindow = (key: string): void => {
    const store = useDuduAdeStore.getState()
    store.openPanel('board')
    store.focusCard(key)
  }
  const nameOf = (key: string): string => windows.find((entry) => entry.key === key)?.name ?? '창'
  const byState = (state: SeaWindow['state']): SeaWindow[] =>
    shown.filter((entry) => entry.state === state)

  const note = (patch: Partial<VoiceTrace>): void =>
    setTrace((before) => (before ? { ...before, ...patch } : before))

  const answer = async (yes: boolean): Promise<void> => {
    const current = ask
    setAsk(null)
    if (!current || !yes) {
      setLit([])
      note({ end: 'stop' })
      say(current ? '하지 않고 두겠습니다' : '무엇을 할지 말씀해 주세요')
      return
    }
    setMode('think')
    const result = await current.onYes()
    note({ end: 'done' })
    say(result)
  }
  const suggest = (task: string): void => {
    const offer = (plan: TaskPlan): void => {
      const target = plan.place === 'window' ? plan.windowKey : null
      setLit(target ? [target] : [])
      const who = plan.team
        .map((entry) => `${entry.role}에 ${memberLabel(entry.member)}`)
        .join(', ')
      const question = target
        ? `"${nameOf(target)}" 터미널에서 이어서 할까요? ${plan.reason}`
        : `${plan.place === 'folder' ? '새 폴더를 만들고 ' : ''}새 터미널에서 시작할까요? ${who}를 추천합니다`
      note({
        place: target ? nameOf(target) : plan.place === 'folder' ? '새 폴더' : '새 터미널',
        end: 'ask'
      })
      say(question, {
        yes: '시작하기',
        edit: () => useCommandBar.getState().openBar(task, attachments.files),
        onYes: async () => {
          planner.cancel()
          const result = await runTask({
            task,
            plan,
            files: attachments.files,
            terminal: terminals.find((entry) => entry.key === plan.windowKey),
            workspace: planner.workspaces.find((entry) => entry.id === planner.workspaceId),
            neighbors: planner.neighbors
          })
          if (result.ok) {
            attachments.clear()
          }
          return result.ok ? result.said : result.error
        }
      })
    }
    setMode('think')
    setSaid('')
    const quick = planner.plan(task, () => undefined)
    // The slower AI plan is for the Cmd+N bar; a spoken question that changes midway would confuse.
    planner.cancel()
    offer(quick)
  }
  const act = (text: string, spoken = true): void => {
    turn.current += 1
    if (!text) {
      setMode('idle')
      setTrace(null)
      setSaid('듣지 못했습니다. 다시 말씀해 주세요')
      return
    }
    setHeard(text)
    const intent = voiceIntent(text, windows)
    if (ask && intent.type === 'yes') {
      void answer(true)
      return
    }
    if (ask && intent.type === 'no') {
      void answer(false)
      return
    }
    setAsk(null)
    setLit([])
    const language = spokenLanguage(text)
    setTrace({ language: spoken ? language : null, meaning: null, place: null, end: 'open' })
    // Plain Korean requests are matched here at once; other wording and other languages need a reader.
    if (intent.type === 'unknown' || (language !== null && language !== '한국어')) {
      void understand(text, intent)
    } else {
      carryOut(intent)
    }
  }
  const understand = async (text: string, fallback: VoiceIntent): Promise<void> => {
    const mine = turn.current
    setMode('think')
    setSaid('')
    const meaning = await window.api.shell
      .duduAdeUnderstandVoice?.({
        said: text,
        windows: windows.map(({ key, name }) => ({ key, name }))
      })
      .catch(() => null)
    if (mine !== turn.current) {
      return
    }
    if (!meaning) {
      carryOut(fallback)
    } else if (meaning.type === 'open' || meaning.type === 'send') {
      carryOut({ type: meaning.type, key: meaning.windowKey ?? '', text: meaning.text })
    } else {
      carryOut({ type: meaning.type, text: meaning.text })
    }
  }
  const carryOut = (intent: VoiceIntent): void => {
    if (intent.type === 'status') {
      const working = byState('work')
      note({ meaning: '지금 상황 묻기', place: `터미널 ${shown.length}개 확인`, end: 'done' })
      const asking = byState('ask')
      setLit([...working, ...asking].map((entry) => entry.key))
      const names = working
        .slice(0, 4)
        .map((entry) => entry.name)
        .join(', ')
      say(
        `${working.length > 0 ? `${working.length}개가 작업 중입니다. ${names}${working.length > 4 ? ` 외 ${working.length - 4}개` : ''}` : '작업 중인 터미널이 없습니다'}. ${asking.length > 0 ? `답을 기다리는 터미널은 ${asking.map((entry) => entry.name).join(', ')}입니다` : '답을 기다리는 터미널은 없습니다'}`
      )
    } else if (intent.type === 'decisions') {
      note({ meaning: '내가 답할 것 찾기', place: `터미널 ${shown.length}개 확인`, end: 'done' })
      const asking = byState('ask')
      setLit(asking.map((entry) => entry.key))
      const first = asking[0]
      if (first) {
        const note = meta.get(first.key)?.note
        say(`${first.name} 터미널이 기다립니다. ${note ?? '화면에서 확인해 주세요'}`, {
          yes: '열기',
          onYes: () => {
            openWindow(first.key)
            return '열었습니다'
          }
        })
      } else {
        say('지금 답을 기다리는 터미널이 없습니다')
      }
    } else if (intent.type === 'open') {
      note({ meaning: '터미널 열기', place: nameOf(intent.key), end: 'done' })
      openWindow(intent.key)
    } else if (intent.type === 'send') {
      const terminal = terminals.find((entry) => entry.key === intent.key)
      setLit([intent.key])
      note({ meaning: `전할 말: ${intent.text}`, place: nameOf(intent.key), end: 'ask' })
      const along =
        attachments.files.length > 0 ? `, 자료 ${attachments.files.length}개도 함께` : ''
      say(`"${nameOf(intent.key)}"에 "${intent.text}"라고${along} 전할까요?`, {
        yes: '보내기',
        onYes: async () => {
          const words = taskPrompt(intent.text, null, attachments.files, null, null)
          const sent = terminal ? await sendToCard(terminal, words).catch(() => false) : false
          if (sent) {
            attachments.clear()
          }
          return sent
            ? `${nameOf(intent.key)}에 전했습니다`
            : '보내지 못했습니다. 창이 열려 있는지 확인해 주세요'
        }
      })
    } else if (intent.type === 'task') {
      note({ meaning: `새로 시킬 일: ${intent.text}` })
      suggest(intent.text)
    } else {
      note({ meaning: '무엇을 할지 분명하지 않습니다', end: 'stop' })
      say('무엇을 할지 조금 더 자세히 말씀해 주세요')
    }
  }
  const listen = useListening(root, (text) => act(text))

  const shown = useMemo(
    () =>
      windows.map((entry): SeaWindow => {
        const status = meta.get(entry.key)?.status
        const bucket = agentBucket(status)
        return {
          key: entry.key,
          name: entry.name,
          state: status === 'permission' ? 'ask' : bucket === 'working' ? 'work' : 'rest'
        }
      }),
    [windows, meta]
  )
  // The busiest few, each kept in its place while its state changes.
  const drawn = useMemo(() => {
    const first = new Set(
      shown.toSorted((a, b) => ORDER[a.state] - ORDER[b.state]).slice(0, MAX_LIT)
    )
    return shown.filter((entry) => first.has(entry))
  }, [shown])
  const toggle = useCallback(() => {
    window.speechSynthesis?.cancel()
    if (listen.listening) {
      listen.stop()
    } else if (listen.enabled) {
      setHeard('')
      listen.start()
    }
  }, [listen])
  const pick = useRef({ toggle, openWindow })
  pick.current = { toggle, openWindow }
  useEffect(() => {
    if (!canvas.current) {
      return
    }
    const made = createSea(canvas.current, (key) =>
      key === 'sea' ? pick.current.toggle() : pick.current.openWindow(key)
    )
    sea.current = made
    return () => {
      sea.current = null
      made.stop()
    }
  }, [])
  const words = listen.listening || listen.finishing ? listen.partial : ''
  const seaMode: SeaMode = listen.listening ? 'hear' : listen.finishing ? 'think' : mode
  useEffect(
    () => sea.current?.update({ mode: seaMode, level: listen.level, windows: drawn, lit, words }),
    [seaMode, listen.level, drawn, lit, words]
  )
  const openVoiceSettings = (): void => {
    const state = useAppStore.getState()
    state.openSettingsTarget({ pane: 'voice', repoId: null })
    state.openSettingsPage()
  }
  const spoken = listen.listening ? listen.partial : heard
  const wordCount = listen.listening ? listen.partial.split(/\s+/).filter(Boolean).length : 0
  useEffect(() => {
    if (wordCount > 0) {
      sea.current?.drop(1.1)
    }
  }, [wordCount])
  return (
    <div
      ref={root}
      tabIndex={-1}
      className="dark dudu-sky relative flex h-full min-h-0 flex-col overflow-hidden outline-none"
    >
      <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full" />
      <VoiceCaption
        listening={listen.listening || listen.finishing}
        ready={listen.ready}
        spoken={spoken}
        said={said}
      />
      <div className="pointer-events-none relative mt-auto flex flex-col items-center gap-4 px-6 pb-6 text-center">
        <VoiceSteps
          listening={listen.listening}
          language={spokenLanguage(listen.partial)}
          trace={trace}
        />
        <div className="pointer-events-auto flex flex-wrap justify-center gap-2">
          {ask ? (
            <>
              <Button onClick={() => void answer(true)}>{ask.yes}</Button>
              {ask.edit ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    const { edit } = ask
                    setAsk(null)
                    edit?.()
                  }}
                >
                  바꿔서 시작하기
                </Button>
              ) : null}
              <Button variant="ghost" onClick={() => void answer(false)}>
                그만두기
              </Button>
            </>
          ) : (
            EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => act(example, false)}
                className="rounded-full border border-border bg-card/80 px-3.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                {example}
              </button>
            ))
          )}
        </div>
        <div className="pointer-events-auto flex w-full max-w-2xl items-center gap-3">
          <Button
            size="icon"
            variant={listen.listening ? 'default' : 'secondary'}
            data-guide="voice-talk"
            className="size-12 shrink-0 rounded-full"
            aria-pressed={listen.listening}
            aria-label={
              listen.enabled ? (listen.listening ? '그만 듣기' : '말하기') : '음성 입력 켜기'
            }
            title={listen.enabled ? (listen.listening ? '그만 듣기' : '말하기') : '음성 입력 켜기'}
            onClick={listen.enabled ? toggle : openVoiceSettings}
          >
            {listen.listening ? <Square /> : listen.enabled ? <Mic /> : <Settings />}
          </Button>
          <div className="min-w-0 flex-1 text-left">
            <GlowComposer
              value={typed}
              onChange={setTyped}
              onSubmit={(text) => {
                setTyped('')
                act(text, false)
              }}
              attachments={attachments}
              label="말하는 대신 적기"
              placeholder="말하는 대신 적어도 됩니다"
            />
          </div>
          <Button
            size="icon"
            variant="ghost"
            className={cn('shrink-0 rounded-full', !speak && 'text-muted-foreground')}
            aria-pressed={speak}
            aria-label="답을 소리로 듣기"
            title="답을 소리로 듣기"
            onClick={() => {
              window.speechSynthesis?.cancel()
              setSpeak(!speak)
            }}
          >
            {speak ? <Volume2 /> : <VolumeX />}
          </Button>
        </div>
      </div>
    </div>
  )
}

const ORDER: Record<SeaWindow['state'], number> = { ask: 0, work: 1, rest: 2 }
