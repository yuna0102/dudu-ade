import {
  AlertTriangle,
  Cpu,
  FileCode2,
  FolderGit2,
  GitBranch,
  SquareArrowOutUpRight,
  Workflow,
  Zap
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { GraphNode } from './agent-graph-model'

const ago = (at: number): string => {
  const minutes = Math.round((Date.now() - at) / 60_000)
  return minutes < 1 ? '방금' : `${minutes}분 전`
}

function Row({
  icon: Icon,
  label,
  value,
  mono
}: {
  icon: typeof Cpu
  label: string
  value: string
  mono?: boolean
}): React.JSX.Element {
  return (
    <div className="flex items-center gap-2 py-1 text-xs">
      <Icon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="w-12 shrink-0 text-muted-foreground">{label}</span>
      <span className={`min-w-0 truncate ${mono ? 'font-mono' : ''}`}>{value}</span>
    </div>
  )
}

/** Details of the picked node: where it works, the files it changed, and a way back to its window. */
export function AgentGraphInspector({
  node,
  attention,
  onSelect,
  onOpenWindow,
  onOpenFile
}: {
  node: GraphNode | null
  attention: GraphNode[]
  onSelect: (id: string) => void
  onOpenWindow: (key: string) => void
  onOpenFile: (path: string) => void
}): React.JSX.Element {
  const latest = node?.activity[0]
  const files = (node?.activity ?? []).flatMap((group) =>
    group.files.map((file) => ({
      ...file,
      abs: `${group.repo}/${file.path}`,
      repo: group.repoName
    }))
  )
  return (
    <aside className="flex w-80 shrink-0 flex-col overflow-auto scrollbar-sleek border-l border-border bg-card text-xs">
      {attention.length > 0 ? (
        <section className="border-b border-border p-3">
          <div className="mb-2 flex items-center gap-1.5 text-2xs font-semibold text-amber-300">
            <AlertTriangle className="size-3.5" />
            {`확인 필요 ${attention.length}`}
          </div>
          {attention.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => onSelect(n.id)}
              className="mb-1 flex w-full items-center justify-between rounded-md border border-amber-700/60 bg-amber-950/30 px-2 py-1.5 text-left"
            >
              <span className="truncate font-medium">{n.label}</span>
              <span className="shrink-0 text-2xs text-amber-300">보기</span>
            </button>
          ))}
        </section>
      ) : null}
      {!node ? (
        <p className="p-4 text-muted-foreground">
          노드를 누르면 그 에이전트가 어디서 무엇을 고치는지 보입니다.
        </p>
      ) : (
        <>
          <section className="border-b border-border p-3">
            <div className="mb-2 flex items-start gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary">
                {node.sub ? <Workflow className="size-4" /> : <Cpu className="size-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{node.label}</div>
                <div className="text-2xs text-muted-foreground">
                  {node.sub ? '하위 에이전트' : (node.model ?? '에이전트')}
                </div>
              </div>
            </div>
            {latest ? (
              <>
                <Row icon={FolderGit2} label="저장소" value={latest.repoName} />
                <Row icon={GitBranch} label="브랜치" value={latest.branch} mono />
                <Row
                  icon={Zap}
                  label="최근"
                  value={`${latest.files[0]?.path ?? ''}, ${ago(latest.lastAt)}`}
                  mono
                />
              </>
            ) : (
              <p className="text-muted-foreground">최근 30분 동안 고친 파일이 없습니다</p>
            )}
            {node.bucket === 'attention' ? (
              <div className="mt-2 rounded-md border border-amber-700/60 bg-amber-950/30 p-2 text-amber-100">
                이 창이 사용자의 확인을 기다립니다. 허용과 거절은 창에서 직접 합니다.
              </div>
            ) : null}
            <Button size="xs" className="mt-2" onClick={() => onOpenWindow(node.key)}>
              <SquareArrowOutUpRight />
              창으로 이동
            </Button>
          </section>
          {files.length > 0 ? (
            <section className="p-3">
              <div className="mb-1.5 flex justify-between text-2xs text-muted-foreground">
                <span>최근 30분 동안 고친 파일</span>
                <span>{`${files.length}개`}</span>
              </div>
              {files.map((file) => (
                <button
                  key={file.abs}
                  type="button"
                  onClick={() => onOpenFile(file.abs)}
                  title="코드 파일 카드로 열기"
                  className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-muted/50"
                >
                  <FileCode2 className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px]">{file.path}</span>
                  <span className="shrink-0 text-2xs text-muted-foreground">{ago(file.at)}</span>
                </button>
              ))}
              <p className="mt-1.5 text-2xs text-muted-foreground">
                파일을 누르면 보드에 코드 파일 카드로 열립니다.
              </p>
            </section>
          ) : null}
        </>
      )}
    </aside>
  )
}
