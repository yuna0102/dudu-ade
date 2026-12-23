import {
  FILING_BATCH,
  topicId,
  type BrainTopicFile
} from '../../../../shared/dudu-ade-brain-topics'
import { useBrainStore } from './brain-store'

const AT_ONCE = 3
let last: Promise<unknown> = Promise.resolve()

/**
 * Reads what the files are about and files them by that. Only files not read yet, unless `again` asks for new topics.
 * Returns what went wrong, or null.
 */
export function sortBrain(files: readonly BrainTopicFile[], again = false): Promise<string | null> {
  // One at a time: files brought in meanwhile wait for the topics being made.
  const turn = last.then(() => sort(files, again))
  last = turn
  return turn
}

async function sort(files: readonly BrainTopicFile[], again: boolean): Promise<string | null> {
  const { duduAdeBrainTopics: askTopics, duduAdeBrainFile: askPlaces } = window.api.shell
  const store = useBrainStore.getState
  if (!askTopics || !askPlaces) {
    return null
  }
  const before = store().sorting
  const fresh = again || !before
  const waiting = files
    .filter((file) => fresh || !before.filed[file.id])
    // Neighbours are read together, so an image is judged beside its document.
    .toSorted((a, b) => a.path.localeCompare(b.path))
  if (waiting.length === 0) {
    return null
  }
  store().setProgress({ done: 0, total: waiting.length })
  try {
    if (fresh) {
      const made = await askTopics({
        files: waiting,
        keep: before?.topics.map((topic) => `${topic.top} > ${topic.name}`) ?? []
      })
      if ('error' in made) {
        return made.error
      }
      const alive = new Set(made.topics.map(topicId))
      store().setSorting({
        topics: made.topics,
        filed: Object.fromEntries(
          Object.entries(before?.filed ?? {}).filter(([, filing]) => alive.has(filing.topic))
        )
      })
    }
    const topics = store().sorting?.topics ?? []
    const batches: BrainTopicFile[][] = []
    for (let index = 0; index < waiting.length; index += FILING_BATCH) {
      batches.push(waiting.slice(index, index + FILING_BATCH))
    }
    const retried = new Set<string>()
    let done = 0
    let failed: string | null = null
    const work = async (): Promise<void> => {
      for (let batch = batches.shift(); batch; batch = batches.shift()) {
        const answer = await askPlaces({ files: batch, topics })
        if (!('error' in answer)) {
          store().setSorting({ topics, filed: { ...store().sorting?.filed, ...answer.filed } })
        }
        // A long answer now and then skips files; those get one more turn.
        const left = batch.filter((file) => 'error' in answer || !answer.filed[file.id])
        if (left.length > 0 && !left.some((file) => retried.has(file.id))) {
          left.forEach((file) => retried.add(file.id))
          batches.push(left)
        } else if ('error' in answer) {
          failed = answer.error
        }
        done += batch.length - (left.length > 0 && batches.includes(left) ? left.length : 0)
        store().setProgress({ done, total: waiting.length })
      }
    }
    await Promise.all(Array.from({ length: AT_ONCE }, work))
    return failed
  } catch {
    return '자료를 읽지 못했습니다'
  } finally {
    store().setProgress(null)
  }
}
