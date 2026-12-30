import path from 'node:path'

import { checkCopyKeys } from '@defra/lis-infra-ui-services/copy/check'
import { describe, expect, test } from 'vitest'

import { en } from './en.js'

describe('copy keys', () => {
  test('every key used is in a language file, and every entry is used', () => {
    // Act
    const problems = checkCopyKeys({
      sourceDir: path.resolve(import.meta.dirname, '../..'),
      languageFilePath: path.resolve(import.meta.dirname, 'en.js'),
      entries: en,
      prefix: 'frontOffice'
    })

    // Assert
    expect(problems).toEqual([])
  })
})
