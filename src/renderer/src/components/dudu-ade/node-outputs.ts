import { toast } from 'sonner'
import type { AgentActivity } from '../../../../shared/dudu-ade-code-board'
import { assetKindForPath } from '../../../../shared/dudu-ade-asset-kinds'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host'
import type { CollectedAsset } from './dudu-ade-store-types'
import { useDuduAdeStore } from './dudu-ade-store'

export type OutputKind = CollectedAsset['kind'] | 'code'

/** Something a node's terminal produced: a collected asset of its card, its relay result, or a code file it edited. */
export type NodeOutput = {
  id: string
  kind: OutputKind
  name: string
  location: string
  asset?: CollectedAsset
}

export type CodeApp = 'code' | 'cursor'
export const CODE_APPS: { id: CodeApp; label: string }[] = [
  { id: 'code', label: 'VS Code' },
  { id: 'cursor', label: 'Cursor' }
]

const baseName = (path: string): string =>
  path
    .replace(/[\\/]+$/, '')
    .split(/[\\/]/)
    .pop() || path

/**
 * A node's outputs, newest first: its relay result, the files its card collected, then code its window (and its
 * sub-agents) edited. Relay bookkeeping files and files already listed as assets are left out.
 */
export function nodeOutputs(args: {
  resultPath?: string
  assets: readonly CollectedAsset[]
  activity: readonly AgentActivity[]
  paneKey?: string
}): NodeOutput[] {
  const out: NodeOutput[] = []
  if (args.resultPath) {
    out.push({
      id: `result:${args.resultPath}`,
      kind: 'markdown',
      name: baseName(args.resultPath),
      location: args.resultPath
    })
  }
  for (const asset of args.assets.toSorted((a, b) => b.lastSeenAt - a.lastSeenAt)) {
    if (asset.location !== args.resultPath) {
      out.push({
        id: asset.id,
        kind: asset.kind,
        name: baseName(asset.location),
        location: asset.location,
        asset
      })
    }
  }
  const files = args.activity
    .filter((entry) => args.paneKey && entry.paneKey === args.paneKey)
    .flatMap((entry) => entry.files)
    .toSorted((a, b) => b.at - a.at)
  for (const { path } of files) {
    if (
      path.includes('/.dudu-relay/') ||
      assetKindForPath(path) ||
      out.some((o) => o.location === path)
    ) {
      continue
    }
    out.push({ id: `code:${path}`, kind: 'code', name: baseName(path), location: path })
  }
  return out
}

/** Opens an output the way its kind wants: code and result files in the editor, assets in the app's preview. */
export async function openOutput(output: NodeOutput, codeApp: CodeApp): Promise<void> {
  if (output.asset) {
    if (output.kind === 'artifact-link') {
      void window.api.shell.openUrl(output.location)
    } else {
      useDuduAdeStore.getState().setPreviewAsset(output.asset.id)
    }
    return
  }
  const result = await window.api.shell
    .openInExternalEditor({
      path: output.location,
      command: codeApp,
      ownerHostId: LOCAL_EXECUTION_HOST_ID
    })
    .catch(() => null)
  const app = CODE_APPS.find((a) => a.id === codeApp)?.label ?? codeApp
  if (!result?.ok) {
    toast(
      `${app} 로 열지 못했습니다. ${app} 의 명령줄 도구(${codeApp})가 설치되어 있는지 확인해 주세요`
    )
  }
}
