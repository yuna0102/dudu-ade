import { useState } from 'react'
import { toast } from 'sonner'
import { importedAssetKind } from '../../../../shared/dudu-ade-asset-kinds'
import { useBrainStore } from './brain-store'
import { collectedAssetId, useDuduAdeStore } from './dudu-ade-store'
import type { FoundAsset } from './dudu-ade-store-types'
import { sortBrain } from './sort-brain'

export const NO_SOURCE = {
  worktreeId: '',
  worktreePath: '',
  branch: '',
  tabId: '',
  leafId: ''
}

/** Files the user brings in, from the Finder window or dropped here. They stay where they are; the Brain reads and files them. */
export function useBrainImport(onDone: (ids: string[], linked: number) => void): {
  over: boolean
  pick: () => Promise<void>
  drop: Pick<React.DOMAttributes<HTMLElement>, 'onDragOver' | 'onDragLeave' | 'onDrop'>
} {
  const [over, setOver] = useState(false)
  const bring = async (paths: readonly string[]): Promise<void> => {
    const found = paths.flatMap((location): FoundAsset[] => {
      const kind = importedAssetKind(location)
      return kind
        ? [
            {
              id: collectedAssetId(kind, location),
              kind,
              location,
              source: { terminalTitle: '직접 가져온 자료', ...NO_SOURCE }
            }
          ]
        : []
    })
    if (found.length < paths.length) {
      toast.error(
        `${paths.length - found.length}개는 가져올 수 없는 형식입니다. 문서, PDF, 이미지, 영상, 웹 페이지 파일을 골라 주세요`
      )
    }
    if (found.length === 0) {
      return
    }
    useDuduAdeStore.getState().recordAssets(found, Date.now())
    const problem = await sortBrain(
      found.map(({ id, location }) => ({
        id,
        path: location,
        name: location.split('/').pop() ?? location
      }))
    )
    if (problem) {
      toast.error(`${problem}. 자료는 "분류 안 함"에 있습니다`)
    }
    const ids = found.map((asset) => asset.id)
    const filed = useBrainStore.getState().sorting?.filed
    onDone(ids, ids.filter((id) => filed?.[id]?.topic).length)
  }
  return {
    over,
    pick: async () => {
      const paths = await window.api.shell.pickAttachments()
      if (paths.length > 0) {
        await bring(paths)
      }
    },
    drop: {
      onDragOver: (event) => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault()
          event.dataTransfer.dropEffect = 'copy'
          setOver(true)
        }
      },
      onDragLeave: (event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOver(false)
        }
      },
      onDrop: (event) => {
        setOver(false)
        const paths = [...event.dataTransfer.files]
          .map((file) => window.api.fs.getPathForFile?.(file) ?? '')
          .filter(Boolean)
        if (paths.length > 0) {
          event.preventDefault()
          void bring(paths)
        }
      }
    }
  }
}
