import {
  PERMISSIONS,
  hasPermission
} from '@defra/lis-hubs-infra-access/authorization'
import { getMountPath } from '@defra/lis-hubs-infra-registry'

import { copy } from '#server/copy/index.js'

/**
 * @import { HoldingSummary } from '../view-model.js'
 */

/**
 * @typedef {object} StatusCard
 * @property {string} label
 * @property {number} count
 * @property {'green' | 'amber' | 'red'} status
 * @property {string} [href] makes the card a link
 */

/**
 * @typedef {object} Link
 * @property {string} text
 * @property {string} href
 */

/**
 * @typedef {object} SpeciesSection
 * @property {string} code species code from the registry
 * @property {string} label section heading
 * @property {StatusCard[]} cards
 * @property {string} [unavailableText] shown in place of the cards when the species' data could not be read
 * @property {Link[]} services the species' reporting services
 * @property {Link[]} help guidance and contact links for the species
 */

// Each cattle service, behind the permission to use it on the holding; `path`
// is appended to the spoke's holding mount.
const services = [
  {
    // LRS-0563 Register a cattle birth
    text: copy('LRS-0563'),
    module: 'cattle-register',
    permission: PERMISSIONS.cattleRegisterWrite
  },
  {
    // LRS-0564 Report a cattle off-movement
    text: copy('LRS-0564'),
    module: 'cattle-move',
    path: '/off',
    permission: PERMISSIONS.cattleMoveWrite
  },
  {
    // LRS-0565 Report a cattle on-movement
    text: copy('LRS-0565'),
    module: 'cattle-move',
    path: '/on',
    permission: PERMISSIONS.cattleMoveWrite
  },
  {
    // LRS-0566 Report a cattle death
    text: copy('LRS-0566'),
    module: 'cattle-death',
    permission: PERMISSIONS.cattleDeathWrite
  }
]

const help = [
  {
    // LRS-0567 GOV.UK guidance for cattle
    text: copy('LRS-0567'),
    href: 'https://www.gov.uk/government/collections/keeping-cattle-bison-and-buffalo-in-england-and-wales'
  },
  {
    // LRS-0568 Contact BCMS
    text: copy('LRS-0568'),
    href: 'https://www.gov.uk/government/organisations/british-cattle-movement-service'
  }
]

/**
 * The cattle section of the holding overview: the cattle-on-holding card
 * linking to the cattle list (the cattle-home spoke's holding page), the
 * in-progress and errors cards (or a notice in their place when the counts
 * could not be read), the cattle services the user may use on the
 * holding, and the help links.
 *
 * @param {Pick<HoldingSummary, 'cph' | 'cattle'>} summary
 * @param {object} user the signed-in user's authorization
 * @returns {SpeciesSection}
 */
export function toCattleSection({ cph, cattle }, user) {
  return {
    code: 'ctt',
    // LRS-0559 Cattle
    label: copy('LRS-0559'),
    cards: cattle
      ? [
          {
            // LRS-0504 Cattle on holding
            label: copy('LRS-0504'),
            count: cattle.on_holding,
            status: 'green',
            href: getMountPath('cattle-home', 'holding', { cph })
          },
          {
            // LRS-0560 In progress
            label: copy('LRS-0560'),
            count: cattle.in_progress,
            status: 'amber'
          },
          {
            // LRS-0561 Cattle with errors
            label: copy('LRS-0561'),
            count: cattle.with_errors,
            status: 'red'
          }
        ]
      : [],
    // LRS-0562 Cattle information is currently unavailable...
    unavailableText: cattle ? undefined : copy('LRS-0562'),
    services: services
      .filter(({ permission }) => hasPermission(user, { permission, cph }))
      .map(({ text, module, path = '' }) => ({
        text,
        href: `${getMountPath(module, 'holding', { cph })}${path}`
      })),
    help
  }
}
