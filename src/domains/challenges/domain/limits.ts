// ADR 0030. Each bound is also enforced in the challenges migration (CHECK or trigger); change both together.

/** Longest user deck name, in characters (decks.name CHECK). */
export const MAX_DECK_NAME_LENGTH = 60
/** Longest Prompt text, in characters (prompts.text, spins.prompt_text and spins.modifier_text CHECKs). */
export const MAX_PROMPT_TEXT_LENGTH = 120
/** Longest stored Prompt ref, in characters (spins.prompt_ref and modifier_ref CHECKs). */
export const MAX_PROMPT_REF_LENGTH = 200
/** Longest built-in deck slug a user deck can be copied from (decks.copied_from CHECK). */
export const MAX_DECK_SLUG_LENGTH = 100
/** User decks per owner (trigger). */
export const MAX_DECKS_PER_OWNER = 50
/** Prompts per user deck (trigger). */
export const MAX_PROMPTS_PER_DECK = 200
/** Spins one owner may sync per rolling hour, counted by server created_at (trigger). */
export const SPINS_PER_HOUR = 60
/** Oldest accepted spun_at, in days before now (trigger). */
export const SPUN_AT_MAX_PAST_DAYS = 30
/** Latest accepted spun_at, in minutes after now: device clock skew (trigger). */
export const SPUN_AT_MAX_FUTURE_MINUTES = 5
/** Longest timer, in hours after spun_at (spins.timer_ends_at CHECK). */
export const TIMER_MAX_HOURS = 24

// Boards (Blueprint 261016g, G7). Enforced in the boards migration (B2) as CHECKs or triggers; change both together.

/** Longest Board name, in characters (boards.name CHECK). */
export const MAX_BOARD_NAME_LENGTH = 60
/** Members per Board (join_board RPC). */
export const MAX_BOARD_MEMBERS = 12
/** Open Boards per owner (create_board RPC). */
export const MAX_OPEN_BOARDS_PER_OWNER = 20
/** Shortest Board timer, in minutes (boards.timer_minutes CHECK). */
export const BOARD_TIMER_MIN_MINUTES = 5
/** Longest Board timer, in minutes: 24 hours (boards.timer_minutes CHECK). */
export const BOARD_TIMER_MAX_MINUTES = 1440
/** Furthest a Board end date may lie after now, in days (boards.ends_at CHECK against created_at). */
export const BOARD_ENDS_MAX_DAYS = 31
/** Decks one Board may draw from: the 10 built-in prompt decks plus one user deck, with headroom (CHECK). */
export const MAX_BOARD_DECKS = 11
/** Longest deck ref on a Board, in characters (boards.deck_refs CHECK via private.valid_deck_refs). */
export const MAX_DECK_REF_LENGTH = 100
/** Prompts a Board's stored pool may hold (set_board_pool limit). */
export const MAX_BOARD_POOL_PROMPTS = 2000
/** Fewest Shots a Board may require per Prompt (boards.shots_required CHECK). */
export const MIN_SHOTS_REQUIRED = 1
/** Most Shots a Board may require per Prompt (boards.shots_required CHECK). */
export const MAX_SHOTS_REQUIRED = 10
/** Shots required per Prompt when the creator does not choose. */
export const DEFAULT_SHOTS_REQUIRED = 3
/** Length of a Weekly Board, in days. */
export const WEEKLY_BOARD_DAYS = 7
/** Bingo card sizes: 3 x 3 or 5 x 5. */
export const BINGO_SIZES = [3, 5] as const
