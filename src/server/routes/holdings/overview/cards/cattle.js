import {
  PERMISSIONS,
  hasPermission
} from '@defra/lis-hubs-infra-access/authorization'
import { getMountPath } from '@defra/lis-hubs-infra-registry'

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
    text: 'Register a cattle birth',
    module: 'cattle-register',
    permission: PERMISSIONS.cattleRegisterWrite
  },
  {
    text: 'Report a cattle off-movement',
    module: 'cattle-move',
    path: '/off',
    permission: PERMISSIONS.cattleMoveWrite
  },
  {
    text: 'Report a cattle on-movement',
    module: 'cattle-move',
    path: '/on',
    permission: PERMISSIONS.cattleMoveWrite
  },
  {
    text: 'Report a cattle death',
    module: 'cattle-death',
    permission: PERMISSIONS.cattleDeathWrite
  }
]

const help = [
  {
    text: 'GOV.UK guidance for cattle',
    href: 'https://www.gov.uk/government/collections/keeping-cattle-bison-and-buffalo-in-england-and-wales'
  },
  {
    text: 'Contact BCMS',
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
    label: 'Cattle',
    cards: cattle
      ? [
          {
            label: 'Cattle on holding',
            count: cattle.on_holding,
            status: 'green',
            href: getMountPath('cattle-home', 'holding', { cph })
          },
          { label: 'In progress', count: cattle.in_progress, status: 'amber' },
          {
            label: 'Cattle with errors',
            count: cattle.with_errors,
            status: 'red'
          }
        ]
      : [],
    unavailableText: cattle
      ? undefined
      : 'Cattle information is currently unavailable. Refresh the page in your browser or try again later.',
    services: services
      .filter(({ permission }) => hasPermission(user, { permission, cph }))
      .map(({ text, module, path = '' }) => ({
        text,
        href: `${getMountPath(module, 'holding', { cph })}${path}`
      })),
    help
  }
}
