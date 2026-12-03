import { afterEach, describe, expect, test, vi } from 'vitest'

import * as cattleHomeBe4FeClient from '#server/common/helpers/cattle-home-be4fe-client.js'

vi.mock('#server/common/helpers/cattle-home-be4fe-client.js', () => ({
  getHoldingDetails: vi.fn()
}))
// refusePermission writes the warning; its own tests pin the log entry.
vi.mock(
  '@defra/lis-hubs-infra-access/authorization',
  async (importOriginal) => {
    const original = await importOriginal()
    return {
      ...original,
      refusePermission: vi.fn(original.refusePermission)
    }
  }
)

import { refusePermission } from '@defra/lis-hubs-infra-access/authorization'

import { demandHoldingAccess } from './holding-access.js'

const getHoldingDetails = vi.mocked(cattleHomeBe4FeClient.getHoldingDetails)
const h = { continue: Symbol('continue') }

function requestFor(cph, cphsGranted = [cph]) {
  return {
    method: 'get',
    path: `/holdings/${cph}`,
    params: { cph },
    auth: {
      isAuthenticated: true,
      credentials: {
        user: {
          sub: 'user-1',
          statements: [
            {
              role: 'lis-role-cattle-read',
              cphs: cphsGranted,
              permissions: ['lis-perm-cattle-read']
            }
          ]
        }
      }
    }
  }
}

describe('demandHoldingAccess()', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  test('continues for a route with no cph', async () => {
    // Act
    const result = await demandHoldingAccess(
      { params: {}, auth: { isAuthenticated: true, credentials: {} } },
      h
    )

    // Assert
    expect(result).toBe(h.continue)
  })

  test('continues for a request that is not signed in', async () => {
    // Act
    const result = await demandHoldingAccess(
      { params: { cph: '12/345/0001' }, auth: { isAuthenticated: false } },
      h
    )

    // Assert
    expect(result).toBe(h.continue)
    expect(getHoldingDetails).not.toHaveBeenCalled()
  })

  test('continues for a holding the user may read, without calling the BE4FE', async () => {
    // Act
    const result = await demandHoldingAccess(requestFor('12/345/0001'), h)

    // Assert
    expect(result).toBe(h.continue)
    expect(getHoldingDetails).not.toHaveBeenCalled()
  })

  test('answers 404 for a malformed cph without calling the BE4FE', async () => {
    // Act
    const result = await demandHoldingAccess(
      requestFor('12/345', ['12/345']),
      h
    )

    // Assert
    expect(result.output.statusCode).toBe(404)
    expect(getHoldingDetails).not.toHaveBeenCalled()
  })

  test('answers 403 and logs a warning for a holding that exists but the user may not read', async () => {
    // Arrange
    getHoldingDetails.mockResolvedValueOnce({ cph: '12/345/0001' })

    // Act
    const result = await demandHoldingAccess(
      requestFor('12/345/0001', ['24/118/0042']),
      h
    )

    // Assert
    expect(getHoldingDetails).toHaveBeenCalledWith('12/345/0001')
    expect(result.output.statusCode).toBe(403)
    expect(refusePermission).toHaveBeenCalledTimes(1)
    expect(refusePermission).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/holdings/12/345/0001' })
    )
  })

  test('answers 404 for a cph the BE4FE does not know', async () => {
    // Arrange
    getHoldingDetails.mockResolvedValueOnce(null)

    // Act
    const result = await demandHoldingAccess(
      requestFor('99/999/9999', ['24/118/0042']),
      h
    )

    // Assert
    expect(result.output.statusCode).toBe(404)
  })

  test('lets a BE4FE failure through as an error', async () => {
    // Arrange
    const failure = new Error('be4fe unavailable')
    getHoldingDetails.mockRejectedValueOnce(failure)

    // Act & Assert
    await expect(
      demandHoldingAccess(requestFor('12/345/0001', ['24/118/0042']), h)
    ).rejects.toBe(failure)
  })
})
