import { hasPermission } from '@defra/lis-hubs-infra-access/authorization'

import { copy } from '#server/copy/index.js'
import { speciesCards } from './cards/index.js'

/**
 * @typedef {object} HoldingSummary
 * @property {string} cph
 * @property {string | null} name
 * @property {{ on_holding: number, in_progress: number, with_errors: number } | null} cattle null when the cattle counts could not be read
 */

/**
 * Maps the holding summary onto the overview page: heading, the section
 * tabs and one section per species the user may read on the holding, with
 * its cards and links.
 *
 * @param {HoldingSummary} summary
 * @param {object} user the signed-in user's authorization
 * @returns {object} The overview page template data
 */
export function toHoldingOverviewViewModel(summary, user) {
  const { cph } = summary
  const holdingName = summary.name ?? null

  return {
    pageTitle: holdingName ?? cph,
    holdingName,
    cph,
    tabs: [
      // LRS-0547 Overview
      { text: copy('LRS-0547'), href: `/holdings/${cph}`, active: true },
      // LRS-0546 Holding details
      { text: copy('LRS-0546'), href: `/holdings/${cph}/details` }
    ],
    speciesSections: speciesCards
      .filter(({ permission }) => hasPermission(user, { permission, cph }))
      .map(({ toSection }) => toSection(summary, user))
  }
}
