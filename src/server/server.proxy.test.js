import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi
} from 'vitest'

const { getHoldingDetails, getHubJwt } = vi.hoisted(() => ({
  getHoldingDetails: vi.fn(),
  getHubJwt: vi.fn()
}))

vi.mock(
  '#server/common/helpers/cattle-home-be4fe-client.js',
  async (importOriginal) => ({
    ...(await importOriginal()),
    getHoldingDetails
  })
)
vi.mock(
  '@defra/lis-hubs-infra-access/authentication',
  async (importOriginal) => ({
    ...(await importOriginal()),
    getHubJwt
  })
)

import { HUB_AUTH_STRATEGY } from '@defra/lis-hubs-infra-access/authentication'

const otherKeepersCredentials = {
  user: {
    sub: 'user-1',
    statements: [
      {
        role: 'lis-role-cattle-read',
        cphs: ['12/345/0001'],
        permissions: ['lis-perm-cattle-read']
      }
    ]
  },
  authorizedSpecies: ['ctt'],
  refused: false
}

// The hub answers these itself, before the request reaches the spoke.
describe('#frontOfficeServer proxied spoke paths', () => {
  let server

  beforeAll(async () => {
    const { createServer } = await import('./server.js')
    server = await createServer()
    await server.initialize()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  afterAll(async () => {
    await server?.stop({ timeout: 0 })
  })

  test("refuses a proxied spoke path for another keeper's holding with a 403 before calling the spoke", async () => {
    // Arrange
    getHoldingDetails.mockResolvedValueOnce({ cph: '22/002/0002' })

    // Act
    const response = await server.inject({
      method: 'GET',
      url: '/holdings/22/002/0002/cattle',
      auth: {
        strategy: HUB_AUTH_STRATEGY,
        credentials: otherKeepersCredentials
      }
    })

    // Assert
    expect(response.request.route.path).toBe('/holdings/{cph*3}/cattle/{path*}')
    expect(response.statusCode).toBe(403)
    expect(response.result).toContain(
      'Sorry, you are not authorised to view this page'
    )
    expect(getHubJwt).not.toHaveBeenCalled()
  })

  test('answers 404 for a proxied spoke path of a holding that does not exist', async () => {
    // Arrange
    getHoldingDetails.mockResolvedValueOnce(null)

    // Act
    const response = await server.inject({
      method: 'GET',
      url: '/holdings/99/999/9999/cattle',
      auth: {
        strategy: HUB_AUTH_STRATEGY,
        credentials: otherKeepersCredentials
      }
    })

    // Assert
    expect(response.statusCode).toBe(404)
    expect(response.result).toContain('Page not found')
    expect(getHubJwt).not.toHaveBeenCalled()
  })

  test("names the spoke's context when the holding check fails on a proxied spoke path", async () => {
    // Arrange
    getHoldingDetails.mockRejectedValueOnce(new Error('BE4FE unreachable'))

    // Act
    const response = await server.inject({
      method: 'GET',
      url: '/holdings/99/999/9999/cattle/death',
      auth: {
        strategy: HUB_AUTH_STRATEGY,
        credentials: otherKeepersCredentials
      }
    })

    // Assert
    expect(response.statusCode).toBe(500)
    expect(response.result).toContain(
      'Death reports are currently unavailable.'
    )
    expect(getHubJwt).not.toHaveBeenCalled()
  })
})
