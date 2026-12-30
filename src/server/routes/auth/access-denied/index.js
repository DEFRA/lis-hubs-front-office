/** @import { Server } from '@hapi/hapi' */

import { withErrorContext } from '@defra/lis-infra-ui-services/errors'
import { statusCodes } from '@defra/lis-infra-ui-services/status-codes'

import { copy } from '#server/copy/index.js'
import { ACCESS_DENIED_PATH } from '../index.js'

export const accessDenied = {
  plugin: {
    name: 'access-denied',
    /**
     * Registers the route on the server.
     * @param {Server} server - The Hapi server
     */
    register(server) {
      server.route(
        // LRS-0509 Access permissions
        withErrorContext(copy('LRS-0509'), [
          {
            method: 'GET',
            path: ACCESS_DENIED_PATH,
            // A refused user stays signed in so they can sign out from here.
            options: { auth: { mode: 'try' } },
            handler(request, h) {
              return h
                .view('auth/access-denied/index', {
                  // LRS-0510 You do not have permission to use this service yet
                  pageTitle: copy('LRS-0510'),
                  ...(request.auth.isAuthenticated
                    ? { signOutHref: '/signout' }
                    : {})
                })
                .code(statusCodes.forbidden)
            }
          }
        ])
      )
    }
  }
}
