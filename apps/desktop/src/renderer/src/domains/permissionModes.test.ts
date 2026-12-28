import { expect, it } from 'vitest'
import { permissionMode } from './permissionModes'

it('maps old workspace and conversation settings to full access while preserving inheritance', () => {
  expect(permissionMode('never')).toBe('full-access')
  expect(permissionMode('full-access')).toBe('full-access')
  expect(permissionMode('on-request')).toBe('on-request')
  expect(permissionMode('untrusted')).toBe('untrusted')
  expect(permissionMode(undefined)).toBeUndefined()
})
