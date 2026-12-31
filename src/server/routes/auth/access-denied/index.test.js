import { afterEach, describe, expect, test, vi } from 'vitest'

const { completeAuthorizationCodeGrant } = vi.hoisted(() => ({
  completeAuthorizationCodeGrant: vi.fn()
}))

vi.mock('#server/common/helpers/auth/oidc.js', async (importOriginal) => ({
  ...(await importOriginal()),
  completeAuthorizationCodeGrant
}))

import { ERROR_CONTEXT_PLUGIN_NAME } from '@defra/lis-infra-ui-services/errors'

import { config } from '#config/config.js'
import { createServer } from '#server/server.js'

describe('#accessDenied', () => {
  afterEach(() => {
    config.set('auth.allowList.enabled', false)
    config.set('auth.allowList.emails', [])
  })

  test('Should show the no-access page without needing a session', async () => {
    const server = await createServer()
    await server.initialize()

    const response = await server.inject({
      method: 'GET',
      url: '/auth/access-denied'
    })

    await server.stop({ timeout: 0 })

    expect(response.statusCode).toBe(403)
    expect(response.result).toContain(
      'You do not have permission to use this service yet'
    )
    expect(response.result).toMatch(
      /<title>\s*You do not have permission to use this service yet/
    )
    expect(response.result).not.toContain('Sign out')
  })

  test('Should declare the context of the currently unavailable page', async () => {
    // Arrange
    const server = await createServer()

    // Act
    const route = server.match('GET', '/auth/access-denied')

    // Assert
    expect(route.settings.plugins[ERROR_CONTEXT_PLUGIN_NAME]).toEqual({
      context: 'Access permissions'
    })
  })

  test('Should offer sign out to a signed-in user who is not authorised', async () => {
    // Arrange
    const server = await createServer()
    await server.initialize()

    // A real refused sign-in, so the stored session the re-check reads exists.
    config.set('auth.allowList.enabled', true)
    config.set('auth.allowList.emails', ['keeper@example.com'])
    const user = { sub: 'user-1', email: 'someone.else@example.com' }
    completeAuthorizationCodeGrant.mockResolvedValueOnce({
      user,
      authSession: { ...user, idToken: 'id-token' },
      accessToken: 'access-token',
      returnUrl: '/'
    })
    const signIn = await server.inject({ method: 'GET', url: '/sso' })
    const cookie = [signIn.headers['set-cookie']]
      .flat()
      .map((value) => value.split(';')[0])
      .join('; ')

    // Act
    const response = await server.inject({
      method: 'GET',
      url: '/auth/access-denied',
      headers: { cookie }
    })
    await server.stop({ timeout: 0 })

    // Assert
    expect(response.statusCode).toBe(403)
    expect(response.result).toContain(
      'You do not have permission to use this service yet'
    )
    expect(response.result).toMatch(
      /<a href="\/signout"[^>]*class="govuk-button"[^>]*>\s*Sign out\s*<\/a>/
    )
  })

  test('shows the BCMS contact sentence with a link to the BCMS page', async () => {
    // Arrange
    const server = await createServer()
    await server.initialize()

    // Act
    const response = await server.inject({
      method: 'GET',
      url: '/auth/access-denied'
    })
    await server.stop({ timeout: 0 })

    // Assert
    expect(response.result).toMatch(
      /If you think you should have access, contact the <a class="govuk-link" href="https:\/\/www\.gov\.uk\/government\/organisations\/british-cattle-movement-service">British Cattle Movement Service \(BCMS\)<\/a>\./
    )
  })

  test('keeps the CTS Online line', async () => {
    // Arrange
    const server = await createServer()
    await server.initialize()

    // Act
    const response = await server.inject({
      method: 'GET',
      url: '/auth/access-denied'
    })
    await server.stop({ timeout: 0 })

    // Assert
    expect(response.result).toContain(
      'You can still use <a class="govuk-link" href="https://www.gov.uk/cattle-tracing-online">Cattle Tracing Service (CTS) Online</a>.'
    )
  })
})
