// B7 fixtures shared by challenges and shots tests, so the `?post&board&cell` contract (produced by challenges' postCellHref,
// parsed by shots' cellFromSearch and destinationFromPath) and the `from=board:<id>:card` contract (cardShotHref, lightbox) are
// pinned with the same literal ids on both sides. Fake ids only. The expected strings are literals, never built by the code under test.
export const BINGO_BOARD = '66666666-6666-4666-8666-666666666666'
export const BINGO_CELL = '55555555-5555-4555-8555-5555555555c1'
export const BINGO_SHOT = '11111111-1111-4111-8111-111111111111'
/** What a empty cell links to: the upload sheet with the Board selected and the cell carried silently (B3 §2.4). */
export const POST_CELL_SEARCH = `?post&board=${BINGO_BOARD}&cell=${BINGO_CELL}`
/** What a marked cell links to: the lightbox, told to go Back to the card. */
export const CARD_SHOT_HREF = `/shots/${BINGO_SHOT}?from=board:${BINGO_BOARD}:card`
