/** @import { Server } from '@hapi/hapi' */

import { withErrorContext } from '@defra/lis-infra-ui-services/errors'

import { copy } from '#server/copy/index.js'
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
        // LRS-0515 Your holdings
        withErrorContext(copy('LRS-0515'), [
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
