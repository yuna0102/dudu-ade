/** A subject the files are about, found by reading them: a wide one (`top`) and a narrower hub under it. */
export type BrainTopic = { top: string; name: string; about: string }

export type BrainTopicFile = { id: string; name: string; path: string }

/** Where one file belongs; an empty topic means none fits. `also` names other hubs it touches; `words` are what it is about. */
export type BrainFiling = {
  topic: string
  also: string[]
  words: string[]
  /** The document's own title, for files all called index.html. */
  title?: string
}

export type BrainTopicsResult = { topics: BrainTopic[] } | { error: string }
export type BrainFilingResult = { filed: Record<string, BrainFiling> } | { error: string }

export const topicId = (topic: Pick<BrainTopic, 'top' | 'name'>): string =>
  `topic:${topic.top}/${topic.name}`
export const topId = (top: string): string => `topic:${top}`

/** Marks a file from a folder the user excluded; the Brain does not show it. */
export const HIDDEN_TOPIC = 'hidden'

/** Files sent to the model at once. */
export const FILING_BATCH = 45
