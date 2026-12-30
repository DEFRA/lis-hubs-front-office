/** @import { Server } from '@hapi/hapi' */

import { withErrorContext } from '@defra/lis-infra-ui-services/errors'

import { homeController } from './controller.js'

export const home = {
  plugin: {
    name: 'home',
    /**
     * Registers the route on the server.
     * @param {Server} server - The Hapi server
     */
    register(server) {
      server.route(
        withErrorContext('Your holdings', [
          {
            method: 'GET',
            path: '/',
            options: { auth: { mode: 'try' } },
            ...homeController
          }
        ])
      )
    }
  }
}
