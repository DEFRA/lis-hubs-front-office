import { ERROR_CONTEXT_PLUGIN_NAME } from '@defra/lis-infra-ui-services/errors'

import { copy } from '#server/copy/index.js'

/** @import { Server } from '@hapi/hapi' */

/**
 * The context of each spoke mount the proxy serves, following the heading of
 * the spoke's main page. A failure the hub answers itself on one of these
 * paths (the spoke unreachable, its circuit open, or the holding guard's
 * BE4FE call failing) then shows "<context> are currently unavailable."
 * rather than the problem with the service page. A page the spoke renders
 * passes through unchanged. Asset mounts have no page, so no context.
 */
export const proxyErrorContexts = {
  // LRS-0504 Cattle on holding
  '/holdings/{cph*3}/cattle/{path*}': copy('LRS-0504'),
  // LRS-0505 Birth registrations
  '/holdings/{cph*3}/cattle/register/{path*}': copy('LRS-0505'),
  // LRS-0506 Cattle movements
  '/holdings/{cph*3}/cattle/move/{path*}': copy('LRS-0506'),
  // LRS-0507 Death reports
  '/holdings/{cph*3}/cattle/death/{path*}': copy('LRS-0507'),
  // LRS-0508 Cattle details
  '/animals/cattle/{path*}': copy('LRS-0508')
}

const PROXY_PLUGIN_NAME = 'proxy'

/**
 * Declares the context of the proxy's routes as they are added, as the proxy
 * plugin builds them itself. Register it before the proxy plugin.
 */
export const proxyErrorContext = {
  plugin: {
    name: 'proxy-error-context',
    /**
     * @param {Server} server
     */
    register(server) {
      server.events.on('route', (route) => {
        const context = proxyErrorContexts[route.path]

        if (context && route.realm.plugin === PROXY_PLUGIN_NAME) {
          route.settings.plugins = {
            ...route.settings.plugins,
            [ERROR_CONTEXT_PLUGIN_NAME]: { context }
          }
        }
      })
    }
  }
}
