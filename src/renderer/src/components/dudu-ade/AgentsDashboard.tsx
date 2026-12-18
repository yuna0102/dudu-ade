import { useEffect, useState } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store'
import type { AgentToolStatus } from '../../../../shared/dudu-ade-terminal-models'
import { AGENTS_COPY } from './agents-copy'
import { limitsLine, limitsOf } from './AgentControls'
import { agentOfModel, usageBucketLines } from './antigravity-models'
import { useDuduAdeStore } from './dudu-ade-store'

export function openAccountSettings(): void {
  const store = useAppStore.getState()
  store.openSettingsTarget({ pane: 'accounts', repoId: null })
  store.openSettingsPage()
}

/** Connected agent CLIs, provider quota bars (including Antigravity model pools) and active window models. */
export function AgentsDashboard(): React.JSX.Element {
  const [tools, setTools] = useState<AgentToolStatus[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const models = useDuduAdeStore((s) => s.terminalModels)
  const rateLimits = useAppStore((s) => s.rateLimits)
  const refreshRateLimits = useAppStore((s) => s.refreshRateLimits)
  useEffect(() => {
    void window.api.shell.duduAdeAgentTools?.().then((found) => setTools(found ?? []))
  }, [])
  const windows = Object.entries(models).filter(([, entry]) => entry.model || entry.agent)
  const refreshUsage = (): void => {
    setRefreshing(true)
    void refreshRateLimits().finally(() => setRefreshing(false))
  }
  return (
    <div className="h-full overflow-auto scrollbar-sleek p-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{AGENTS_COPY.tools}</h2>
            <div className="flex items-center gap-1.5">
              <Button size="xs" variant="ghost" disabled={refreshing} onClick={refreshUsage}>
                <RefreshCw className={cn(refreshing && 'animate-spin')} />
                사용량 새로 고침
              </Button>
              <Button size="xs" variant="outline" onClick={openAccountSettings}>
                <Plus />
                {AGENTS_COPY.connectHint}
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {tools.map((tool) => {
              const limits = limitsOf(rateLimits, tool.agent)
              const buckets = usageBucketLines(limits)
              return (
                <div key={tool.agent} className="rounded-lg border border-border p-3">
                  <div className="text-sm font-medium">{AGENTS_COPY.groups[tool.agent]}</div>
                  <div className="mt-1 font-mono text-2xs text-muted-foreground">
                    {tool.command}
                  </div>
                  <div
                    className={cn(
                      'mt-2 text-xs',
                      tool.installed ? 'text-emerald-500' : 'text-muted-foreground'
                    )}
                  >
                    {tool.installed ? AGENTS_COPY.installed : AGENTS_COPY.notInstalled}
                  </div>
                  <div className="mt-1 text-2xs text-muted-foreground">
                    {AGENTS_COPY.usage}: {limitsLine(limits)}
                  </div>
                  {buckets.length > 0 ? (
                    <div className="mt-2 flex flex-col gap-1 border-t border-border/60 pt-1.5">
                      {buckets.slice(0, 4).map((bucket) => (
                        <div key={bucket.label} className="flex flex-col gap-0.5 text-3xs">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-muted-foreground">{bucket.label}</span>
                            <span className="shrink-0 font-mono">{bucket.usedPercent}%</span>
                          </div>
                          <div className="h-1 overflow-hidden rounded-full bg-muted">
                            <div
                              className={cn(
                                'h-full',
                                bucket.usedPercent >= 95 ? 'bg-destructive' : 'bg-primary'
                              )}
                              style={{ width: `${bucket.usedPercent}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {tool.agent === 'antigravity' &&
                  tool.installed &&
                  limits?.status === 'unavailable' ? (
                    <div className="mt-1.5 text-3xs text-amber-500">
                      터미널에서 agy login 후 새로 고침해 주세요
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        </section>
        <section>
          <h2 className="mb-2 text-sm font-semibold">{AGENTS_COPY.windows}</h2>
          {windows.length === 0 ? (
            <div className="text-xs text-muted-foreground">{AGENTS_COPY.noWindows}</div>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border">
              {windows.map(([paneKey, entry]) => {
                const agent = agentOfModel(entry)
                return (
                  <div
                    key={entry.sessionId ?? paneKey}
                    className="flex items-center gap-3 px-3 py-2 text-xs"
                  >
                    <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-3xs text-muted-foreground">
                      {AGENTS_COPY.groups[agent]}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {entry.name ?? entry.sessionId?.slice(0, 8) ?? paneKey.slice(0, 8)}
                    </span>
                    <span className="font-mono">{entry.model ?? '-'}</span>
                    <span className="w-16 text-right text-muted-foreground">
                      {entry.effort ?? ''}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </section>
        <p className="text-xs text-muted-foreground">{AGENTS_COPY.usageLater}</p>
      </div>
    </div>
  )
}
