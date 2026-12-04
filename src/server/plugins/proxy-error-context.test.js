import Boom from '@hapi/boom'
import hapi from '@hapi/hapi'
import { catchAll } from '@defra/lis-infra-ui-services/errors'
import { afterEach, describe, expect, test } from 'vitest'

import { proxyErrorContext } from './proxy-error-context.js'

const failing = () => {
  throw Boom.badGateway('Spoke unreachable')
}

function routesPlugin(name, paths) {
  return {
    name,
    register(server) {
      server.route(
        paths.map((path) => ({ method: '*', path, handler: failing }))
      )
    }
  }
}

describe('proxyErrorContext', () => {
  let server

  async function createServer(plugins) {
    server = hapi.server()
    server.decorate('toolkit', 'view', function (template, context) {
      return this.response({ template, context })
    })
    await server.register([proxyErrorContext.plugin, ...plugins])
    server.ext('onPreResponse', catchAll)
    await server.initialize()
  }

  afterEach(async () => {
    await server?.stop({ timeout: 0 })
  })

  test.each([
    ['/holdings/12/345/6789/cattle', 'Cattle on this holding'],
    ['/holdings/12/345/6789/cattle/animals', 'Cattle on this holding'],
    ['/holdings/12/345/6789/cattle/register/tag-list', 'Birth registrations'],
    ['/holdings/12/345/6789/cattle/move', 'Cattle movements'],
    ['/holdings/12/345/6789/cattle/death/submit', 'Death reports'],
    ['/animals/cattle/UK123456301550', 'Cattle details']
  ])(
    'a hub failure on the proxied path %s shows "%s are currently unavailable."',
    async (url, context) => {
      // Arrange
      await createServer([
        routesPlugin('proxy', [
          '/holdings/{cph*3}/cattle/{path*}',
          '/holdings/{cph*3}/cattle/register/{path*}',
          '/holdings/{cph*3}/cattle/move/{path*}',
          '/holdings/{cph*3}/cattle/death/{path*}',
          '/animals/cattle/{path*}'
        ])
      ])

      // Act
      const response = await server.inject({ method: 'POST', url })

      // Assert
      expect(response.statusCode).toBe(502)
      expect(response.request.response.source).toEqual({
        template: 'error/currently-unavailable',
        context: {
          pageTitle: 'Sorry, there is a problem with the service',
          context
        }
      })
    }
  )

  test('a proxied asset path keeps the problem with the service page', async () => {
    // Arrange
    await createServer([
      routesPlugin('proxy', ['/assets/cattle-register/{path*}'])
    ])

    // Act
    const response = await server.inject('/assets/cattle-register/x.css')

    // Assert
    expect(response.request.response.source.template).toBe(
      'error/problem-with-service'
    )
  })

  test('the same path added by another plugin is left without a context', async () => {
    // Arrange
    await createServer([
      routesPlugin('not-the-proxy', ['/holdings/{cph*3}/cattle/{path*}'])
    ])

    // Act
    const response = await server.inject('/holdings/12/345/6789/cattle')

    // Assert
    expect(response.request.response.source.template).toBe(
      'error/problem-with-service'
    )
  })
})
