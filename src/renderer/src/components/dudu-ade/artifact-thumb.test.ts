import { describe, expect, it } from 'vitest'
import { artifactIdOf } from './ArtifactThumb'

describe('artifactIdOf', () => {
  it('reads the id from claude.ai artifact addresses only', () => {
    expect(artifactIdOf('https://claude.ai/artifact/5aPq2xYz9AbCdEfGhIjKlM')).toBe(
      '5aPq2xYz9AbCdEfGhIjKlM'
    )
    expect(artifactIdOf('https://claude.ai/public/artifacts/abc123-def')).toBe('abc123-def')
    expect(artifactIdOf('https://evil.example/artifact/abc123')).toBeNull()
    expect(artifactIdOf('https://claude.ai/artifact/../x')).toBeNull()
  })
})
