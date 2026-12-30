/** @import { HoldingDetails } from '#server/common/helpers/cattle-home-be4fe-client.js' */

import { copy } from '#server/copy/index.js'

/**
 * One summary list row. A missing or empty value shows `emptyText` when
 * given, otherwise the "Not supplied" tag.
 *
 * @typedef {object} SummaryRow
 * @property {string} key
 * @property {string | null} [text] a single value
 * @property {string[]} [lines] values shown one per line
 * @property {string} [emptyText] what to show instead of the "Not supplied" tag
 */

/**
 * Maps the holding onto the holding details page: heading, the section tabs
 * and the holding and correspondence summary rows.
 *
 * @param {string} cph the CPH the user was authorised for, e.g. 12/345/0001
 * @param {HoldingDetails} holding
 * @returns {object} The holding details page template data
 */
export function toHoldingDetailsViewModel(cph, holding) {
  const name = holding.name || null
  const herdMarks = (holding.herd_marks ?? [])
    .map(({ mark }) => mark)
    .filter(Boolean)

  /** @type {SummaryRow[]} */
  const holdingRows = [
    // LRS-0550 CPH number
    { key: copy('LRS-0550'), text: cph },
    // LRS-0542 Holding name
    { key: copy('LRS-0542'), text: name },
    // LRS-0551 Address
    { key: copy('LRS-0551'), lines: (holding.address ?? []).filter(Boolean) },
    {
      // LRS-0552 Herd marks
      // LRS-0553 Herd mark
      key: herdMarks.length > 1 ? copy('LRS-0552') : copy('LRS-0553'),
      lines: herdMarks,
      // LRS-0554 Not recorded
      emptyText: copy('LRS-0554')
    }
  ]

  /** @type {SummaryRow[]} */
  const correspondenceRows = [
    {
      // LRS-0551 Address
      key: copy('LRS-0551'),
      lines: (holding.correspondence_address ?? []).filter(Boolean)
    }
  ]

  return {
    // LRS-0546 Holding details
    pageTitle: `${copy('LRS-0546')} - ${name || cph}`,
    cph,
    holdingName: name,
    tabs: [
      // LRS-0547 Overview
      { text: copy('LRS-0547'), href: `/holdings/${cph}` },
      {
        // LRS-0546 Holding details
        text: copy('LRS-0546'),
        href: `/holdings/${cph}/details`,
        active: true
      }
    ],
    holdingRows,
    correspondenceRows
  }
}
