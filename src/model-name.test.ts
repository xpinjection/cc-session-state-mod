import { expect, test } from 'claude-code/testing'

import { modelName } from './model-name'

test('a model id of the form claude-<family>-<version> reads as a name', () => {
  expect(modelName('claude-haiku-5-5')).toBe('Haiku 5.5')
  expect(modelName('claude-sonnet-5-5')).toBe('Sonnet 5.5')
  expect(modelName('claude-fable-5-2')).toBe('Fable 5.2')
  expect(modelName('claude-haiku-4-5-20251001')).toBe('Haiku 4.5')
})

test('a window suffix is left out of the name', () => {
  expect(modelName('claude-opus-5-5[1m]')).toBe('Opus 5.5')
})

test('a Bedrock inference profile reads as its model', () => {
  expect(modelName('us.anthropic.claude-sonnet-4-5-20250929-v1:0')).toBe('Sonnet 4.5')
  expect(modelName('global.anthropic.claude-haiku-4-5-20251001-v1:0')).toBe('Haiku 4.5')
})

test('a Bedrock model ARN reads as its model', () => {
  expect(modelName('arn:aws:bedrock:us-east-1::foundation-model/anthropic.claude-opus-4-1-20250805-v1:0')).toBe(
    'Opus 4.1',
  )
})

test('a Vertex id reads as its model', () => {
  expect(modelName('claude-sonnet-4-5@20250929')).toBe('Sonnet 4.5')
})

test("a gateway's dotted version reads in full", () => {
  expect(modelName('anthropic/claude-sonnet-4.5')).toBe('Sonnet 4.5')
  expect(modelName('claude-opus-4.1')).toBe('Opus 4.1')
})

test('a date after the major version is not read as a minor version', () => {
  expect(modelName('claude-opus-4-20250514')).toBe('Opus 4')
  expect(modelName('claude-sonnet-4@20250514')).toBe('Sonnet 4')
})

test('an older id, version before family, reads as a name', () => {
  expect(modelName('claude-3-5-haiku-20241022')).toBe('Haiku 3.5')
  expect(modelName('claude-3-haiku-20240307')).toBe('Haiku 3')
  expect(modelName('anthropic.claude-3-5-sonnet-20241022-v2:0')).toBe('Sonnet 3.5')
})

test('a model id of any other form is shown as given', () => {
  expect(modelName('my-deployment')).toBe('my-deployment')
  expect(modelName('gpt-5')).toBe('gpt-5')
  expect(modelName('claude-opus')).toBe('claude-opus')
  expect(modelName('haiku')).toBe('haiku')
  expect(modelName('')).toBe('')
})

test('another id longer than 32 characters keeps its first 15 and last 16 around an ellipsis', () => {
  expect(modelName('arn:aws:bedrock:us-east-1:123456789012:application-inference-profile/a1b2c3d4e5f6')).toBe(
    'arn:aws:bedrock…ile/a1b2c3d4e5f6',
  )
  const exactly32 = 'a'.repeat(32)
  expect(modelName(exactly32)).toBe(exactly32)
  expect(modelName(`${exactly32}b`)).toBe(`${'a'.repeat(15)}…${'a'.repeat(15)}b`)
})
