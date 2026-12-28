import { expect, it, vi } from 'vitest'
import { importFolder, readSkill, saveSkill } from './skills'

const call = vi.hoisted(() => vi.fn())
vi.mock('../gateway/connection', () => ({ gateway: () => ({ call }) }))
vi.mock('../gateway/run', () => ({ run: (_: unknown, action: () => Promise<unknown>) => action() }))
vi.mock('../platform/desktop', () => ({ desktop: { skills: { import: async () => ({ ok: true, folder: 'notes', files: [] }) } } }))

it('keeps both descriptions through import and edit, and allows clearing the short one', async () => {
  const skill = { name: 'notes', shortDescription: 'Draft notes', description: 'Write notes from the changelog.' }
  call.mockResolvedValueOnce({ skill: { ...skill, instructions: 'Read the log.', files: [] } })
  const draft = await importFolder()
  expect(draft?.fields).toMatchObject(skill)
  await saveSkill(draft!.fields)
  expect(call).toHaveBeenLastCalledWith('skill/set', expect.objectContaining(skill))

  call.mockResolvedValueOnce({ skill: { ...skill, roles: ['full-main-agent'] }, instructions: 'Read the log.', files: [] })
  const edit = await readSkill('notes')
  expect(edit).toMatchObject(skill)
  await saveSkill({ ...edit!, shortDescription: ' ' })
  expect(call).toHaveBeenLastCalledWith('skill/set', expect.objectContaining({ description: skill.description }))
  expect(call.mock.lastCall![1]).not.toHaveProperty('shortDescription')
})

it('keeps a legacy description when no short description was supplied', async () => {
  const skill = { name: 'legacy', description: 'Draft from the log.', roles: ['full-main-agent'] }
  call.mockResolvedValueOnce({ skill, instructions: 'Read the log.', files: [] })
  const edit = await readSkill('legacy')
  expect(edit?.shortDescription).toBe('')
  await saveSkill(edit!)
  expect(call).toHaveBeenLastCalledWith('skill/set', expect.objectContaining({ description: skill.description }))
  expect(call.mock.lastCall![1]).not.toHaveProperty('shortDescription')
})
