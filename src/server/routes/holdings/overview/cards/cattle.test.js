import { describe, expect, test, vi } from 'vitest'

vi.mock('@defra/lis-hubs-infra-registry', () => ({
  getMountPath: (module, _mount, { cph }) =>
    module === 'cattle-home'
      ? `/holdings/${cph}/cattle`
      : `/holdings/${cph}/cattle/${module.replace('cattle-', '')}`
}))

import { toCattleSection } from './cattle.js'

function userWith(permissions, cphs = ['12/345/0001']) {
  return { statements: [{ role: 'r', cphs, permissions }] }
}

const allServices = [
  'lis-perm-cattle-register-write',
  'lis-perm-cattle-move-write',
  'lis-perm-cattle-death-write'
]

describe('toCattleSection()', () => {
  test('builds the cattle cards, every service the user may use, and help, linking only the cattle-on-holding card', () => {
    // Arrange
    const summary = {
      cph: '12/345/0001',
      cattle: { on_holding: 18, in_progress: 4, with_errors: 2 }
    }

    // Act
    const result = toCattleSection(summary, userWith(allServices))

    // Assert
    expect(result).toEqual({
      code: 'ctt',
      label: 'Cattle',
      cards: [
        {
          label: 'Cattle on holding',
          count: 18,
          status: 'green',
          href: '/holdings/12/345/0001/cattle'
        },
        { label: 'In progress', count: 4, status: 'amber' },
        { label: 'Cattle with errors', count: 2, status: 'red' }
      ],
      services: [
        {
          text: 'Register a cattle birth',
          href: '/holdings/12/345/0001/cattle/register'
        },
        {
          text: 'Report a cattle off-movement',
          href: '/holdings/12/345/0001/cattle/move/off'
        },
        {
          text: 'Report a cattle on-movement',
          href: '/holdings/12/345/0001/cattle/move/on'
        },
        {
          text: 'Report a cattle death',
          href: '/holdings/12/345/0001/cattle/death'
        }
      ],
      help: [
        {
          text: 'GOV.UK guidance for cattle',
          href: 'https://www.gov.uk/government/collections/keeping-cattle-bison-and-buffalo-in-england-and-wales'
        },
        {
          text: 'Contact BCMS',
          href: 'https://www.gov.uk/government/organisations/british-cattle-movement-service'
        }
      ]
    })
  })

  test('replaces the cards with a notice, keeping services and help, when the counts are unavailable', () => {
    // Arrange
    const summary = { cph: '12/345/0001', cattle: null }

    // Act
    const result = toCattleSection(summary, userWith(allServices))

    // Assert
    expect(result.cards).toEqual([])
    expect(result.unavailableText).toBe(
      'Cattle information is currently unavailable. Refresh the page in your browser or try again later.'
    )
    expect(result.services).toHaveLength(4)
    expect(result.help).toHaveLength(2)
  })

  test('shows zero counts as zero', () => {
    // Arrange
    const summary = {
      cph: '12/345/0001',
      cattle: { on_holding: 0, in_progress: 0, with_errors: 0 }
    }

    // Act
    const result = toCattleSection(summary, userWith(allServices))

    // Assert
    expect(result.cards.map((card) => card.count)).toEqual([0, 0, 0])
  })

  test('lists only the services the user may use on the holding', () => {
    // Arrange
    const summary = {
      cph: '12/345/0001',
      cattle: { on_holding: 1, in_progress: 0, with_errors: 0 }
    }

    // Act
    const result = toCattleSection(
      summary,
      userWith(['lis-perm-cattle-read', 'lis-perm-cattle-register-write'])
    )

    // Assert
    expect(result.services).toEqual([
      {
        text: 'Register a cattle birth',
        href: '/holdings/12/345/0001/cattle/register'
      }
    ])
  })

  test('lists both movement links for cattle-move write and neither for cattle-move admin alone', () => {
    // Arrange
    const summary = {
      cph: '12/345/0001',
      cattle: { on_holding: 1, in_progress: 0, with_errors: 0 }
    }

    // Act
    const writer = toCattleSection(
      summary,
      userWith(['lis-perm-cattle-move-write'])
    )
    const admin = toCattleSection(
      summary,
      userWith(['lis-perm-cattle-move-admin'])
    )

    // Assert
    expect(writer.services).toEqual([
      {
        text: 'Report a cattle off-movement',
        href: '/holdings/12/345/0001/cattle/move/off'
      },
      {
        text: 'Report a cattle on-movement',
        href: '/holdings/12/345/0001/cattle/move/on'
      }
    ])
    expect(admin.services).toEqual([])
  })

  test('lists no services when the user may only use them on another holding', () => {
    // Arrange
    const summary = {
      cph: '12/345/0001',
      cattle: { on_holding: 1, in_progress: 0, with_errors: 0 }
    }

    // Act
    const result = toCattleSection(
      summary,
      userWith(allServices, ['24/118/0042'])
    )

    // Assert
    expect(result.services).toEqual([])
  })
})
