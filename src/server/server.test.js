import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi
} from 'vitest'

import Boom from '@hapi/boom'

const { getUserDetails, createUser, completeAuthorizationCodeGrant } =
  vi.hoisted(() => ({
    getUserDetails: vi.fn(),
    createUser: vi.fn(),
    completeAuthorizationCodeGrant: vi.fn()
  }))

vi.mock(
  '#server/common/helpers/cattle-home-be4fe-client.js',
  async (importOriginal) => ({
    ...(await importOriginal()),
    getUserDetails,
    createUser
  })
)
// Only the tests that stub a grant get one; the rest reach the real helper.
vi.mock('#server/common/helpers/auth/oidc.js', async (importOriginal) => {
  const actual = await importOriginal()

  return {
    ...actual,
    completeAuthorizationCodeGrant: (...args) =>
      completeAuthorizationCodeGrant(...args) ??
      actual.completeAuthorizationCodeGrant(...args)
  }
})

import { HUB_AUTH_STRATEGY } from '@defra/lis-hubs-infra-access/authentication'
import { ERROR_CONTEXT_PLUGIN_NAME } from '@defra/lis-infra-ui-services/errors'

import { config } from '#config/config.js'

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

describe('#frontOfficeServer', () => {
  const originalLogFormat = process.env.LOG_FORMAT
  let createServer
  let server

  afterEach(() => {
    vi.restoreAllMocks()
    config.set('maintenance.enabled', false)
    config.set('maintenance.availableFrom', '')
    config.set('auth.allowList.enabled', false)
    config.set('auth.allowList.emails', [])
  })

  beforeAll(async () => {
    process.env.LOG_FORMAT = 'pretty'
    ;({ createServer } = await import('./server.js'))
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    if (server) {
      await server.stop({ timeout: 0 })
    }

    if (originalLogFormat === undefined) {
      delete process.env.LOG_FORMAT
    } else {
      process.env.LOG_FORMAT = originalLogFormat
    }
  })

  test('Should return a no-content favicon route for the front-office shell', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/favicon.ico'
    })

    expect(response.statusCode).toBe(204)
  })

  test('Should apply a content security policy header to front-office responses', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/health'
    })

    expect(response.statusCode).toBe(200)
    expect(response.headers['content-security-policy']).toContain(
      "default-src 'self'"
    )
  })

  test('Should render the front-office welcome page', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/'
    })

    expect(response.statusCode).toBe(200)
    expect(response.result).toContain('Livestock Information')
  })

  test('Should list the essential cookies on the cookies page', async () => {
    // Act
    const response = await server.inject({
      method: 'GET',
      url: '/cookies'
    })

    // Assert
    expect(response.statusCode).toBe(200)
    expect(response.result).toContain(
      'Keeps you signed in as you move between pages'
    )
    expect(response.result).toContain('After 4 hours, or when you sign out')
    expect(response.result).toContain('Saves your cookie consent settings')
    expect(response.result).toContain('After 1 year')
  })

  test('Should render the page not found page for an unknown path', async () => {
    // Act
    const response = await server.inject({
      method: 'GET',
      url: '/no-such-page',
      headers: {
        cookie:
          'cookies_policy=%7B%22essential%22%3Atrue%2C%22analytics%22%3Atrue%7D'
      }
    })

    // Assert
    expect(response.statusCode).toBe(404)
    expect(response.result).not.toContain('govuk-cookie-banner')
    expect(response.result).toContain('Page not found')
    expect(response.result).toContain(
      'Sorry, we could not find the page you were looking for.'
    )
    expect(response.result).toContain(
      '<a class="govuk-link" href="/">Home page</a>'
    )
    expect(response.result).toContain(
      '<a class="govuk-link" href="/">Get started</a>'
    )
    expect(response.result).toContain(
      '<a class="govuk-link" href="https://www.gov.uk/">GOV.UK</a>'
    )
  })

  test('shows the generic error page naming Your holdings when the home page cannot load', async () => {
    // Arrange
    getUserDetails.mockRejectedValueOnce(
      Boom.serverUnavailable('be4fe unavailable')
    )

    // Act
    const response = await server.inject({
      method: 'GET',
      url: '/',
      auth: {
        strategy: HUB_AUTH_STRATEGY,
        credentials: otherKeepersCredentials
      }
    })

    // Assert
    expect(response.statusCode).toBe(503)
    expect(response.result).toContain(
      'Your holdings are currently unavailable.'
    )
    expect(response.result).toContain(
      'Refresh the page in your browser or try again later.'
    )
    expect(response.result).not.toContain('>Try again later.<')
    expect(response.result).not.toContain('British Cattle Movement Service')
  })

  test('an identity provider error on /sso still shows the 5xx page', async () => {
    // Act
    const response = await server.inject({
      method: 'GET',
      url: '/sso?error=access_denied&error_description=JOURNEY-CANARY-do-not-log'
    })

    // Assert
    expect(response.statusCode).toBe(400)
    expect(response.result).toContain(
      'Sorry, there is a problem with the service'
    )
    expect(response.result).toContain('>Try again later.<')
    expect(response.result).toContain('British Cattle Movement Service (BCMS)')
    expect(response.result).not.toContain('are currently unavailable')
  })

  test('Should keep the hardening headers on the swapped error response', async () => {
    // Act
    const response = await server.inject({
      method: 'GET',
      url: '/no-such-page'
    })

    // Assert
    expect(response.statusCode).toBe(404)
    expect(response.headers['content-security-policy']).toContain(
      "default-src 'self'"
    )
    expect(response.headers['x-content-type-options']).toBe('nosniff')
    expect(response.headers['strict-transport-security']).toBeDefined()
    expect(response.headers['referrer-policy']).toBeDefined()
    expect(response.headers['permissions-policy']).toBeDefined()
  })

  test('Should answer every page with the service unavailable page and a 503 when maintenance is enabled', async () => {
    // Arrange
    config.set('maintenance.enabled', true)
    config.set('maintenance.availableFrom', '2026-11-19T09:00')
    const maintenanceServer = await createServer()
    await maintenanceServer.initialize()

    // Act
    const responses = await Promise.all(
      ['/', '/holdings/22/001/0001/cattle', '/auth/login'].map((url) =>
        maintenanceServer.inject({ method: 'GET', url })
      )
    )
    await maintenanceServer.stop({ timeout: 0 })

    // Assert
    for (const response of responses) {
      expect(response.statusCode).toBe(503)
      expect(response.result).toContain('Sorry, the service is unavailable')
      expect(response.result).toContain(
        'You will be able to use the service from 9am on Thursday 19 November 2026.'
      )
      expect(response.headers['retry-after']).toBeDefined()
    }
  })

  test('Should say the service will be available later when maintenance is enabled with no time', async () => {
    // Arrange
    config.set('maintenance.enabled', true)
    config.set('maintenance.availableFrom', '')
    const maintenanceServer = await createServer()
    await maintenanceServer.initialize()

    // Act
    const response = await maintenanceServer.inject({
      method: 'GET',
      url: '/'
    })
    await maintenanceServer.stop({ timeout: 0 })

    // Assert
    expect(response.statusCode).toBe(503)
    expect(response.result).toContain('Sorry, the service is unavailable')
    expect(response.result).toContain(
      'You will be able to use the service later.'
    )
    expect(response.headers['retry-after']).toBeUndefined()
  })

  test('Should serve pages as normal when only the time is set', async () => {
    // Arrange
    config.set('maintenance.enabled', false)
    config.set('maintenance.availableFrom', '2026-11-19T09:00')
    const normalServer = await createServer()
    await normalServer.initialize()

    // Act
    const response = await normalServer.inject({
      method: 'GET',
      url: '/'
    })
    await normalServer.stop({ timeout: 0 })

    // Assert
    expect(response.statusCode).toBe(200)
    expect(response.result).toContain('Livestock Information')
    expect(response.result).not.toContain('Sorry, the service is unavailable')
    expect(response.headers['retry-after']).toBeUndefined()
  })

  test('Should keep /health up during maintenance', async () => {
    // Arrange
    config.set('maintenance.enabled', true)
    config.set('maintenance.availableFrom', '2026-11-19T09:00')
    const maintenanceServer = await createServer()
    await maintenanceServer.initialize()

    // Act
    const response = await maintenanceServer.inject({
      method: 'GET',
      url: '/health'
    })
    await maintenanceServer.stop({ timeout: 0 })

    // Assert
    expect(response.statusCode).toBe(200)
  })

  test('Should render the holdings table', async () => {
    const result = await server.render('home/holdings', {
      pageTitle: 'My holdings',
      holdings: [
        {
          countyParishHoldingNumber: '12/345/0001',
          holdingName: 'Oakfield Farm',
          roleName: 'Owner'
        },
        {
          countyParishHoldingNumber: '24/118/0042',
          holdingName: null,
          roleName: 'Agent'
        }
      ]
    })

    expect(result).toContain('<h1 class="govuk-heading-xl">My holdings</h1>')
    expect(result).toContain(
      '<div class="lis-scrollable-pane" data-module="lis-scrollable-pane" role="region" tabindex="0" aria-label="My holdings table">'
    )
    expect(result).toContain(
      '<a class="govuk-link" href="/holdings/12/345/0001">12/345/0001</a>'
    )
    expect(result).toContain('<td class="govuk-table__cell">Oakfield Farm</td>')
    expect(result).toContain('<td class="govuk-table__cell">Agent</td>')
    expect(result).toContain(
      '<td class="govuk-table__cell"><strong class="govuk-tag govuk-tag--red">Not supplied</strong></td>'
    )
  })

  test('Should render the CPH as a row header in the holdings table', async () => {
    // Arrange
    const context = {
      pageTitle: 'My holdings',
      holdings: [
        {
          countyParishHoldingNumber: '12/345/0001',
          holdingName: 'Oakfield Farm',
          roleName: 'Owner'
        }
      ]
    }

    // Act
    const result = await server.render('home/holdings', context)

    // Assert
    expect(result).toContain('<th scope="row"')
  })

  test('Should render the related content landmark on the welcome page', async () => {
    // Act
    const response = await server.inject({
      method: 'GET',
      url: '/'
    })

    // Assert
    expect(response.result).toContain(
      '<aside aria-labelledby="related-content-title">'
    )
    expect(response.result).toMatch(/<h2 [^>]*id="related-content-title"/)
  })

  test('Should capitalise the KRDS role in the holdings table', async () => {
    // Arrange
    const context = {
      pageTitle: 'My holdings',
      holdings: [
        {
          countyParishHoldingNumber: '12/345/0001',
          holdingName: 'Oakfield Farm',
          roleName: 'owner'
        }
      ]
    }

    // Act
    const result = await server.render('home/holdings', context)

    // Assert
    expect(result).toContain('<td class="govuk-table__cell">Owner</td>')
    expect(result).not.toContain('<td class="govuk-table__cell">owner</td>')
  })

  test('Should render the no-holdings page', async () => {
    const result = await server.render('home/no-holdings', {
      pageTitle: 'My holdings'
    })

    expect(result).toContain(
      'No holdings are currently linked to this account.'
    )
    expect(result).not.toContain('govuk-table')
  })
})

describe('#frontOfficeServer allow-list re-check', () => {
  const refusedUser = {
    sub: 'unapproved-farmer',
    email: 'unapproved@example.com',
    firstName: 'Unapproved',
    lastName: 'Farmer'
  }
  let server

  /**
   * Carries a response's set-cookie headers onto a cookie header, newest value per name.
   * @param {object} response - The injected response.
   * @param {string} [cookie] - The cookie header sent with the request.
   * @returns {string} The cookie header for the next request.
   */
  function cookiesFrom(response, cookie = '') {
    const jar = new Map(
      cookie
        .split('; ')
        .filter(Boolean)
        .map((pair) => pair.split(/=(.*)/s).slice(0, 2))
    )
    for (const setCookie of [response.headers['set-cookie'] ?? []].flat()) {
      const [name, value] = setCookie.split(';')[0].split(/=(.*)/s)
      jar.set(name, value)
    }

    return [...jar].map(([name, value]) => `${name}=${value}`).join('; ')
  }

  async function signInRefused() {
    completeAuthorizationCodeGrant.mockResolvedValueOnce({
      user: refusedUser,
      authSession: { ...refusedUser, idToken: 'id-token' },
      accessToken: 'access-token',
      returnUrl: '/'
    })
    const response = await server.inject({ method: 'GET', url: '/sso' })
    expect(response.headers.location).toBe('/auth/access-denied')

    return cookiesFrom(response)
  }

  beforeAll(async () => {
    const { createServer } = await import('./server.js')
    server = await createServer()
    await server.initialize()
  })

  afterEach(() => {
    vi.clearAllMocks()
    config.set('auth.allowList.enabled', false)
    config.set('auth.allowList.emails', [])
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('a session refused by the allow-list is let in on the next request once the address is on the list', async () => {
    // Arrange
    config.set('auth.allowList.enabled', true)
    config.set('auth.allowList.emails', ['keeper@example.com'])
    const cookie = await signInRefused()
    const userDetails = {
      subject: refusedUser.sub,
      cphs: [
        {
          cph: '12/345/0001',
          role: 'owner',
          holding_id: 'holding-1',
          holding_name: 'Oakfield Farm'
        },
        {
          cph: '24/118/0042',
          role: 'keeper',
          holding_id: 'holding-2',
          holding_name: 'Brook Farm'
        }
      ]
    }
    createUser.mockResolvedValue(userDetails)
    getUserDetails.mockResolvedValue(userDetails)
    config.set('auth.allowList.emails', [
      'keeper@example.com',
      refusedUser.email
    ])

    // Act
    const readmitted = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie }
    })
    const home = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie: cookiesFrom(readmitted, cookie) }
    })

    // Assert
    expect(readmitted.statusCode).toBe(302)
    expect(readmitted.headers.location).toBe('/')
    expect(home.statusCode).toBe(200)
    expect(home.result).toContain(
      '<h1 class="govuk-heading-xl">My holdings</h1>'
    )
    expect(home.result).toContain('12/345/0001')
    expect(home.result).toContain('24/118/0042')
    expect(createUser).toHaveBeenCalledTimes(1)
  })

  test('a refused session stays on /auth/access-denied while the address is not on the list', async () => {
    // Arrange
    config.set('auth.allowList.enabled', true)
    config.set('auth.allowList.emails', ['keeper@example.com'])
    const cookie = await signInRefused()

    // Act
    const response = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie }
    })

    // Assert
    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/auth/access-denied')
    expect(createUser).not.toHaveBeenCalled()
  })
})

describe('log format mapping', () => {
  afterEach(() => {
    delete process.env.LOG_FORMAT
  })

  test('server.js maps LOG_FORMAT=pretty onto the logger pretty-print format', async () => {
    // Arrange
    process.env.LOG_FORMAT = 'pretty'
    vi.resetModules()

    // Act
    const { logger } = await import('@defra/lis-hubs-infra-core')
    await import('./server.js')

    // Assert
    expect(logger.format).toBe('pretty-print')
  })

  test('server.js passes any other LOG_FORMAT value through to the logger unchanged', async () => {
    // Arrange
    process.env.LOG_FORMAT = 'ecs'
    vi.resetModules()

    // Act
    const { logger } = await import('@defra/lis-hubs-infra-core')
    await import('./server.js')

    // Assert
    expect(logger.format).toBe('ecs')
  })
})

describe('error contexts', () => {
  // Routes that render no page of their own: redirects, health, static files,
  // the spokes' assets and the catch-all page not found.
  const routesWithoutPages = new Set([
    'get /auth/login',
    'get /auth/logout',
    'get /favicon.ico',
    'get /health',
    'get /public/google-tag.js',
    'get /public/{param*}',
    'get /sso',
    '* /{unroutedPath*}'
  ])

  test('every page and form submission route declares a context', async () => {
    // Arrange
    const { createServer } = await import('./server.js')
    const server = await createServer()

    // Act
    const withoutContext = server
      .table()
      .map((route) => ({
        route: `${route.method} ${route.path}`,
        context: route.settings.plugins[ERROR_CONTEXT_PLUGIN_NAME]?.context
      }))
      .filter(
        ({ route, context }) =>
          !context &&
          !routesWithoutPages.has(route) &&
          !route.startsWith('* /assets/')
      )
      .map(({ route }) => route)

    // Assert
    expect(withoutContext).toEqual([])
  })
})
