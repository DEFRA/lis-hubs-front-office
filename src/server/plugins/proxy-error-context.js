import { ERROR_CONTEXT_PLUGIN_NAME } from '@defra/lis-infra-ui-services/errors'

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
  '/holdings/{cph*3}/cattle/{path*}': 'Cattle on this holding',
  '/holdings/{cph*3}/cattle/register/{path*}': 'Birth registrations',
  '/holdings/{cph*3}/cattle/move/{path*}': 'Cattle movements',
  '/holdings/{cph*3}/cattle/death/{path*}': 'Death reports',
  '/animals/cattle/{path*}': 'Cattle details'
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
