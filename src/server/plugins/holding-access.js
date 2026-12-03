import Boom from '@hapi/boom'
import {
  hasPermission,
  refusePermission
} from '@defra/lis-hubs-infra-access/authorization'

import * as cattleHomeBe4FeClient from '#server/common/helpers/cattle-home-be4fe-client.js'
import { speciesCards } from '#server/routes/holdings/overview/cards/index.js'

/** @import { Request, ResponseToolkit, Server } from '@hapi/hapi' */

const cphPattern = /^\d{2}\/\d{3}\/\d{4}$/

/**
 * Only a user granted read on the CPH for at least one species may reach a
 * hub or spoke path that carries it. Another keeper's holding is refused
 * (403); a CPH no holding has is not found (404). CPHs may be enumerable, so
 * the two may differ.
 *
 * @param {Request} request
 * @param {ResponseToolkit} h
 * @returns {Promise<symbol | Boom.Boom>} h.continue, a 403 or a 404
 */
export async function demandHoldingAccess(request, h) {
  const { cph } = request.params

  if (cph === undefined || !request.auth.isAuthenticated) {
    return h.continue
  }

  if (!cphPattern.test(cph)) {
    return Boom.notFound()
  }

  const { user } = request.auth.credentials
  if (
    speciesCards.some(({ permission }) =>
      hasPermission(user, { permission, cph })
    )
  ) {
    return h.continue
  }

  const holding = await cattleHomeBe4FeClient.getHoldingDetails(cph)
  if (holding === null) {
    return Boom.notFound()
  }

  return refusePermission(request)
}

export const holdingAccess = {
  plugin: {
    name: 'holding-access',
    /**
     * @param {Server} server
     */
    register(server) {
      server.ext('onPreHandler', demandHoldingAccess)
    }
  }
}
