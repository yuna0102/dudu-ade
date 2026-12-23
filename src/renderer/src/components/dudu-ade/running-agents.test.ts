import { expect, it } from 'vitest'
import { runningAgents } from './running-agents'

it('leaves out panes that are back at their shell', () => {
  const found = runningAgents(
    { a: { agent: 'claude' }, b: { agent: 'claude' }, c: {} },
    { b: { agent: 'claude', shellForeground: true }, d: { agent: 'codex', shellForeground: false } }
  )
  expect([...found].toSorted()).toEqual(['a', 'd'])
})
