/** @import { Server } from '@hapi/hapi' */

import { withErrorContext } from '@defra/lis-infra-ui-services/errors'

import { copy } from '#server/copy/index.js'
import { holdingDetailsController } from './details/controller.js'
import { holdingOverviewController } from './overview/controller.js'

export const holdings = {
  plugin: {
    name: 'holdings',
    /**
     * Registers the route on the server.
     * @param {Server} server - The Hapi server
     */
    register(server) {
      server.route(
        // LRS-0546 Holding details
        withErrorContext(copy('LRS-0546'), [
          {
            method: 'GET',
            path: '/holdings/{cph*3}',
            ...holdingOverviewController
          },
          {
            method: 'GET',
            path: '/holdings/{cph*3}/details',
            ...holdingDetailsController
          }
        ])
      )
    }
  }
}
