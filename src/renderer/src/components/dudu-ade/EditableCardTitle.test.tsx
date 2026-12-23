// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { DUDU_ADE_COPY } from './dudu-ade-copy'
import { EditableCardTitle } from './EditableCardTitle'

afterEach(cleanup)

it('edits the shown title from the pencil without pressing the card under it', () => {
  const onSave = vi.fn()
  const onCardPress = vi.fn()
  render(
    <div onPointerDown={onCardPress}>
      <EditableCardTitle value={undefined} fallback="Terminal 10" onSave={onSave} />
    </div>
  )
  const pencil = screen.getByRole('button', { name: DUDU_ADE_COPY.renameTitle })
  fireEvent.pointerDown(pencil)
  fireEvent.click(pencil)
  expect(onCardPress).not.toHaveBeenCalled()
  const input = screen.getByDisplayValue('Terminal 10')
  fireEvent.change(input, { target: { value: '리서치' } })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(onSave).toHaveBeenCalledWith('리서치')
})
