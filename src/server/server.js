/** @import { Server } from '@hapi/hapi' */
import path from 'node:path'

import hapi from '@hapi/hapi'
import inert from '@hapi/inert'
import Scooter from '@hapi/scooter'
import { getHubJwt } from '@defra/lis-hubs-infra-access/authentication'
import {
  createProxyPlugin,
  logger,
  requestContext
} from '@defra/lis-hubs-infra-core'
import {
  catchAll,
  createNotFoundRoute
} from '@defra/lis-infra-ui-services/errors'
import { createCookiesPlugin } from '@defra/lis-infra-ui-services/cookies'
import { contentSecurityPolicy } from '@defra/lis-infra-ui-services/content-security-policy'
import { csrfPlugin } from '@defra/lis-infra-ui-services/csrf'
import { createMaintenancePlugin } from '@defra/lis-infra-ui-services/maintenance'
import { createNunjucksConfig } from '@defra/lis-infra-ui-services/nunjucks/plugin'
import { createSessionCachePluginForConfig } from '@defra/lis-infra-ui-services/session-cache'
import { getCacheEngine } from '@defra/lis-infra-ui-services/session-cache/cache-engine'
import { securityHeaders } from '@defra/lis-infra-ui-services/security-headers'
import { setupProxy } from '@defra/lis-infra-ui-services/proxy/setup-proxy'

import { config } from '#config/config.js'
import { copy } from '#server/copy/index.js'
import { auth } from '#server/routes/auth/index.js'
import { health } from '#server/routes/health/index.js'
import { home } from '#server/routes/home/index.js'
import { holdings } from '#server/routes/holdings/index.js'
import { serveStaticFiles } from '#server/plugins/serve-static-files.js'
import { holdingAccess } from '#server/plugins/holding-access.js'
import { proxyErrorContext } from '#server/plugins/proxy-error-context.js'
import { accessDenied } from '#server/routes/auth/access-denied/index.js'

const serviceName = 'lis-hubs-front-office'

logger.level = config.get('log.level')
logger.enabled = config.get('log.enabled')
logger.format =
  config.get('log.format') === 'pretty'
    ? 'pretty-print'
    : config.get('log.format')
logger.serviceName = serviceName
logger.serviceVersion = config.get('serviceVersion')
logger.context.hashSecret = config.get('log.hashSecret')
const requestLogger = logger.hapiPlugin
const sessionCookieName = config.get('session.cache.name')
const sessionCache = createSessionCachePluginForConfig(config)
const proxy = createProxyPlugin({
  hubId: 'front-office',
  environment: config.get('environment'),
  getUserToken: getHubJwt,
  gtmId: config.get('gtmId'),
  proxyTimeout: config.get('proxy.timeout'),
  circuitBreaker: config.get('proxy.circuitBreaker')
})
const nunjucksConfig = createNunjucksConfig({
  config,
  logger,
  gtmId: config.get('gtmId'),
  copy
})

// Listed on the cookies page; every cookie the hub sets is essential. The
// session expiry describes the session.cookie.ttl default.
const essentialCookies = [
  {
    name: sessionCookieName,
    // LRS-0500 Keeps you signed in as you move between pages
    purpose: copy('LRS-0500'),
    // LRS-0501 After 4 hours, or when you sign out
    expires: copy('LRS-0501')
  },
  {
    name: 'cookies_policy',
    // LRS-0502 Saves your cookie consent settings
    purpose: copy('LRS-0502'),
    // LRS-0503 After 1 year
    expires: copy('LRS-0503')
  }
]

/**
 * @returns {Promise<Server>}
 */
export async function createServer() {
  setupProxy({
    proxyUrl: config.get('httpProxy'),
    logger
  })

  const server = hapi.server({
    host: config.get('host'),
    port: config.get('port'),
    routes: {
      validate: {
        options: {
          abortEarly: false
        }
      },
      files: {
        relativeTo: path.resolve(config.get('root'), '.public')
      }
    },
    cache: [
      {
        name: sessionCookieName,
        engine: getCacheEngine({
          engine: config.get('session.cache.engine'),
          config,
          logger
        })
      }
    ],
    state: {
      strictHeader: false
    }
  })

  await server.register([
    requestContext.plugin,
    inert,
    Scooter,
    requestLogger,
    sessionCache,
    nunjucksConfig,
    createMaintenancePlugin({
      enabled: config.get('maintenance.enabled'),
      availableFrom: config.get('maintenance.availableFrom'),
      healthPath: '/health',
      assetPath: config.get('assetPath')
    }),
    serveStaticFiles,
    auth.plugin,
    // After the session and auth, as it keeps its token in the session once
    // the request is authenticated.
    { plugin: csrfPlugin, options: { tokenSource: 'session' } },
    holdingAccess.plugin,
    accessDenied.plugin,
    health.plugin,
    createCookiesPlugin({ essentialCookies }),
    home.plugin,
    holdings.plugin,
    // Before the proxy, so it sees the proxy's routes as they are added.
    proxyErrorContext.plugin,
    proxy.plugin
  ])

  server.route(createNotFoundRoute({ auth: { mode: 'try' } }))
  server.ext('onPreResponse', catchAll)

  // Register the CSP and security-header plugins after the catchAll error
  // handler so their onPreResponse runs last and hardens error responses too.
  await server.register([contentSecurityPolicy, securityHeaders])

  return server
}
