# Challenges context

Decks, Prompts, Spins and Boards ([ADR 0014](../../../docs/adr/0014-ddd-light-bounded-contexts.md)). So far the
built-in deck catalog (S1: decks loaded from `content/decks/` and validated, the Prompt ref format defined), the
schema for user decks, their Prompts and spins (S3), and Spin online (S4: the draw, the timer, saving a spin and the
`/spin` pages), Shots on a spin (S5: the spin wall on `/spin/[id]`, thumbnails on past spins, the outside-time
flag), the golden/blue hour card (S9), the pure Board rules (B1: settings validation, template defaults, status,
target draws, Blind Swap pairing, Bingo progress), the Boards schema with its membership RLS, Board codes and typed
RPC wrappers (B2), create, list and join Boards (B4: the `/boards` pages, the form, the invite sheet and the join
page), the Board page, wall and member management (B6: the rebuilt `/boards/[id]`, `/boards/[id]/members`, the
close, leave and remove actions), weekly extra credit (B9: the form switch, the server-side twist draw and the header line), own decks (S6: create, rename, delete, copy a built-in deck, edit Prompts, the deck list and editor
routes, own decks in the Spin picker), per-member targets, Blind Swap and member names (B5: the `separate` modes, `MemberTargets` on the Board
page, and the SQL draw and pairing), the offline deck pack and offline spins (S7: the `/offline` spinner, the spin
queue and the own-deck cache), Photo Bingo (B7: the card size choice, the server-drawn cells, the card on the
Board page and each member's card on the wall), and Guess the Technique (B8: `technique_guesses`, the guess action
and the lightbox section), and Board invites (F3: the `board_invites` table, the shared member-insert helper and the
invite wrappers and accept action), and the Board invite UI (F4: Invite friends in the sheet, the Invites section on
`/boards`, the Boards nav badge and the invite actions).

## Public exports (`index.ts`)

| Export | Kind | Does |
|---|---|---|
| `parseDeckFile` | function | Validates one deck file's parsed YAML with Zod; throws a `ZodError` when invalid |
| `buildLessonDeck`, `lessonPromptKey` | functions | Pure: `buildLessonDeck(slug, file, lessons)` makes the lessons deck, one Prompt per lesson in the given order, and throws naming an override with no lesson; `lessonPromptKey(lessonSlug)` is the slug with `/` replaced by `--` |
| `parsePromptRef`, `formatPromptRef` | functions | Read and write a Prompt ref: `<deck>/<key>` (built-in) or a uuid (user Prompt). `parsePromptRef` returns `null` for anything else; a uuid never parses as a deck slug |
| `Deck`, `DeckFile`, `BuiltinPrompt`, `PromptRef` | types | A loaded deck (`slug`, `title`, `kind`, `summary`, `prompts`); a validated deck file; one built-in Prompt (`key`, `text`, optional `phoneText`, and `lessonSlug` on a lessons deck); a built or user ref |
| `loadBuiltinDecks` | function, server-only | `(lessons, root?)`: reads and validates `content/decks/*.yml` and returns the decks. Callers pass `loadCatalog().lessons` because challenges does not import learning |
| `draw`, `drawModifier`, `DrawDeck`, `Drawn` | functions, types | Pure (`domain/draw.ts`): pick a Prompt (or a twist) at random from the chosen decks of that kind; `Drawn` is `{ ref, text, lessonSlug? }`. `null` when no chosen deck has a Prompt. `drawCells(decks, size, random)` (B7, same file, not exported from `index.ts`) returns `size * size` distinct Prompts in random order (Fisher-Yates) from the prompt decks, a deck given twice counting once, or `null` when the pool is short; only `createBoardAction` calls it |
| `timerEndsAt`, `timerState`, `TimerChoice`, `TimerState` | functions, types | Pure (`domain/timer.ts`): `timerEndsAt(spunAt, choice, timeZone)` for `off`, `15m`, `1h` or `today` (end of the local day); `timerState(endsAt, now)` is `none`, `running` (with `msLeft`) or `ended` |
| `outsideTime` | function | Pure (`domain/timer.ts`): `outsideTime({ takenAt, createdAt }, { spunAt, timerEndsAt })` takes ISO strings and is true when the Shot was taken outside the spin's timer window. `t = takenAt ?? createdAt`; the window `spunAt <= t <= timerEndsAt` is inclusive; a spin with no timer is never flagged ([DL-0033](../../../docs/ai-methodology/decision-log.md)). Computed on read, never stored. The `/spin/[id]` route composes it into shots' `spinWallLayout` |
| `spinBodySchema`, `toSpinRow`, `SpinBody` | schema, function, type | The `POST /api/spins` body (Zod, strict) and its mapping to the `spins` row |
| `activeSpin`, `countdownLabel`, `lessonHref`, `leadFor`, `SPIN_COPY` | functions, const | Pure page helpers (`domain/spin-model.ts`): the newest Spin whose timer is still running, the "42:17 left" label, the lesson link for a lessons-deck Prompt ref (`null` when the lesson is not in the catalog), the lead line for first use or returning, and the page copy |
| `decksForDevice`, `SpinDeck` | function, type | Pure: resolves each Prompt's text for the device (`phoneText` on a phone, else `text`) and drops lessons-deck Prompts for lessons the device hides. The spin page passes the result to `SpinView`, so the client never sees the other device's text |
| `createSpin` | function, server-only | `(input: unknown)`: Zod-validates the body, requires a signed-in user whose id equals `owner`, checks built-in refs (see [Saving a Spin](#saving-a-spin)), then inserts. Returns `{ ok: true, id }` or `{ ok: false, error: SpinError }` |
| `recentSpins`, `spinDetail` | functions, server-only | The signed-in user's newest Spins (default 20) and one Spin by id (`null` when absent or not theirs). Both read under RLS and throw on a database error |
| `spinPrompts` | function, server-only | `(ids)` to `{ id, prompt }[]` for the caller's own Spins (at most 10 ids, uuids only; foreign or absent ids are simply missing). Throws on a database error. The lightbox route uses it to name the Spins a Shot is on, because shots never queries `spins` |
| `SpinError` | type | `unauthenticated`, `invalid`, `forbidden`, `unknown_prompt`, `rate_limited`, `server_error` |
| `SpinView`, `ActiveSpinCard`, `PastSpins`, `SpinDetail` | components | The `/spin` page's client spinner (draw, twist, timer, decks, Shoot this); the pinned Active spin card with live countdown and Resume; the Recent spins list; the `/spin/[id]` detail. Design: [S4 spec](../../../docs/design/specs/S4-spin-wheel.md), [S5 spec](../../../docs/design/specs/S5-spin-shots.md) |
| `PastSpinThumbs` | type | `Record<spinId, { urls, count }>`: what `PastSpins` takes as `thumbs`, the shape of shots' `spinThumbs`. Each row shows two frames at every width (a photo, a missing-image icon for an unsigned thumb, or a dashed empty slot) and the count only in the link's accessible name. `thumbs` null (the read failed) shows no frames and no count |
| `GoldenHourCard` | component | The golden and blue hour card on `/spin`, under the spinner: today's windows for the saved Home zone, a session pick or the browser's zone ("approx."), or an exact location read once on request. Props: `homeZone` (`string \| null` from `homeZone()`) and the `saveHomeZone` / `clearHomeZone` actions. Design: [S9 spec](../../../docs/design/specs/S9-golden-hour-card.md) |
| `createDeck`, `renameDeck`, `deleteDeck`, `addPrompt`, `editPrompt`, `removePrompt`, `copyBuiltinDeck` | server actions | S6 own-deck writes (`server/deck-actions.ts`, [Own decks](#own-decks)). Each takes `unknown`, Zod-validates, requires a signed-in user and returns `DeckResult`; create, add and copy also return the new `id` |
| `ownDecks`, `ownDeck` | functions, server-only | `ownDecks()`: the signed-in user's decks, oldest first, as `SpinDeck`s with `own: true` (slug = deck uuid, Prompt key = Prompt uuid). `ownDeck(id)`: one deck for the editor (`id`, `name`, `kind`, `copiedFrom`, `prompts`), `null` when the id is malformed, absent or not theirs; cached per request. Both read under RLS and throw on a database error |
| `DeckError`, `DeckResult` | types | `unauthenticated`, `invalid`, `not_found`, `limit_reached`, `server_error`; `DeckResult<T>` is `{ ok: true } & T` or `{ ok: false, error }` |
| `OfflineOwner`, `OwnDeckCache`, `OfflineSpinView` | components | S7, [Offline spinning](#offline-spinning-s7). `OfflineOwner` (`userId`) is mounted in the `(app)` layout and renders nothing: it remembers the verified user as the device's last owner and drops other accounts' cached decks. `OwnDeckCache` (`owner`, `decks`) renders nothing and writes the owner's own decks to IndexedDB; `/spin` mounts it only when the own-deck read succeeded. `OfflineSpinView` (`decks`, `lessonTitles`) is the `/offline` page's spinner. Design: [S7 spec](../../../docs/design/specs/S7-offline-spin.md) |
| `DeckList`, `DeckEditor` | components | The `/spin/decks` list (built-in with Copy, own with links, New deck) and the `/spin/decks/[id]` editor (rename, delete with confirmation, add, edit and remove Prompts). Design: [S6 spec](../../../docs/design/specs/S6-own-decks.md) |
| `DECK_COPY` | const | Pure (`domain/deck-editor-model.ts`): the deck screens' copy. Also exported from `client.ts` ([DL-0034](../../../docs/ai-methodology/decision-log.md)) so `spin/decks/[id]/error.tsx` can import it without pulling in server modules |
| `BOARD_TEMPLATES`, `BoardTemplate`, `TargetMode`, `AssignMode`, `Snapshot`, `BingoSize`, `BoardSettings` | const, types | Pure (`domain/boards.ts`): the Board templates (`plain`, `weekly`, `bingo`, `blind_swap`) and the settings shape. `Snapshot` is a Prompt ref plus its text |
| `validateBoardSettings`, `BoardRule`, `BoardSettingsResult` | function, types | `(input, now)` never throws: `{ ok: true, settings }` or `{ ok: false, rules }`, where each rule code names one broken rule for a UI message. For messages only: the database re-checks every rule (B2) |
| `templateDefaults`, `boardTimerEndsAt`, `boardStatus` | functions | `templateDefaults(template, now)`: Weekly ends in 7 days, Bingo grid 3, Blind Swap `separate` with `swap`. `boardTimerEndsAt(createdAt, minutes)`: the timer counts from creation, display only. `boardStatus` is `open` or `closed` plus `timeUp` |
| `poolSize`, `drawMemberTarget`, `derangement` | functions | `poolSize(decks)`: distinct Prompt refs, used by `createBoardAction`. `drawMemberTarget(decks, taken, random)` and `derangement(memberIds, random)` (Blind Swap pairing as one random cycle, so nobody spins for themselves and, with 4 or more members, no two swap with each other) are the B1 reference rules. Since B5 the app does not call them: the draw and the pairing run in SQL (`set_member_target`, `start_swap`; DL-0049), which re-implements both rules and is what the database tests pin. Keep the two in step if a rule changes |
| `bingoProgress`, `BingoCell`, `BingoLink`, `BingoLine`, `BingoProgress` | function, types | Pure (`domain/bingo.ts`): `bingoProgress(cells, links, memberId, size)` returns the marked positions, the completed lines (rows, columns, diagonals) and `fullCard`. Only `memberId`'s links count |
| `MAX_BOARD_NAME_LENGTH`, `MAX_BOARD_MEMBERS`, `BINGO_SIZES` and the other Board bounds | consts | See [Owned tables](#owned-tables) |
| `openBoards` | function, server-only | `(now = new Date())` to the signed-in user's open Boards `{ id, name, createdAt }`, newest first. RLS returns only Boards they are a member of; closed and ended ones are dropped with `boardStatus`. Signed out gives `[]`; a database error throws. The `(app)` layout passes them through shots' `toBoardDestination` to the upload sheet (B3) |
| `createBoard`, `joinBoardPreview`, `joinBoard`, `regenerateBoardCode`, `removeBoardMember`, `closeBoard` | functions, server-only | Typed wrappers over the Boards RPCs (`server/boards.ts`, [Board RPCs](#board-rpcs)). Each Zod-validates its input, requires a signed-in user and returns `{ ok: true, … }` or `{ ok: false, error: BoardError }` |
| `BoardError` | type | `unauthenticated`, `invalid`, `forbidden`, `limit_reached`, `board_code_invalid`, `owner_cannot_leave`, `swap_started`, `board_invite_invalid` (F3), `server_error`. Defined in `domain/boards.ts` (moved from `server/boards.ts` in S7 so `client.ts` can reach pure Board code without a type import from `server/`, [DL-0051](../../../docs/ai-methodology/decision-log.md)) |
| `BOARD_CODE` | const | Pure (`domain/board-rpc.ts`): the Board code shape, `^[0-9a-f]{20}$`. `domain/board-rpc.ts` also holds the RPC argument mappers (`toCreateBoardArgs`, `boardCodeArgs`, `boardIdArgs`, `removeBoardMemberArgs`); only `BOARD_CODE` is exported |
| `createBoardAction`, `joinBoardAction`, `regenerateBoardCodeAction`, `CreateBoardResult` | server actions, type | `server/create-board.ts`. Each calls `getUser()` and returns a value, and the client navigates (no server redirect), so the form can show field `rules`. Both also revalidate the `(app)` layout on success, so the upload sheet lists the Board at once. `createBoardAction(input)` makes a Weekly, Plain, Blind Swap or (since B7) Photo Bingo Board, with the same target, (since B5) a separate target per member, or (B7) a card: the form sends only the target's built-in Prompt ref, and the stored text, `pool_size` and any drawn target come from `loadBuiltinDecks`. Rejects more than 2000 pool prompts. For a `separate` Board it then calls `set_board_pool` with the resolved built-in pool (retried once; if it still fails the Board exists and drawn targets answer `unavailable`), and in `spin` mode draws the creator's own target. For Photo Bingo (`template: 'bingo'`, `targetMode: 'grid'`, `gridSize` 3 or 5) the client sends only the card size; the action counts the pool, draws the cells with `drawCells` and passes them to `create_board` as `p_cells` in grid order, so a client never supplies cell text or order. A pool below `gridSize` squared answers `{ ok: false, error: 'invalid', rules: ['pool_too_small'] }` with no RPC call; a Bingo Board has no `set_board_pool` call and no target draw, and a `grid` target mode on any template but `bingo` is refused. Extra credit (B9) arrives as `true`, `false` or `null`: `true` on a Weekly Board makes the server draw one Modifier with `drawModifier` from the `modifiers` deck only (`DEFAULT_TWIST_DECKS`, so device-specific decks such as `focal-length-twists` are never drawn) and store its ref and text; the client never sends text. `true` on any other template, or any other value, is rejected with the `extra_credit` rule, and a Weekly draw that finds no twist fails the create with `server_error` rather than dropping it. `joinBoardAction(code)` wraps `joinBoard` and, in `spin` mode, draws the joiner's target right after (a failed draw never fails the join). `regenerateBoardCodeAction(boardId)` wraps `regenerateBoardCode`. `CreateBoardResult` is `{ ok: true, boardId }` or `{ ok: false, error: BoardError, rules? }` |
| `inviteToBoard`, `acceptBoardInvite`, `declineBoardInvite`, `cancelBoardInvite`, `boardInvitableFriends`, `myBoardInvites`, `pendingBoardInviteCount` | functions, server-only | `server/board-invites.ts` (F3): typed wrappers over the seven invite RPCs ([Board invites](#board-invites)). Board ids are Zod uuids and usernames go through `parseUsername` from `@/domains/identity`; invalid input returns `{ ok: false, error: 'board_invite_invalid' }` without calling the database. `inviteToBoard(boardId, username)`, `declineBoardInvite(boardId)` and `cancelBoardInvite(boardId, username)` return `{ ok: true }` or `{ ok: false, error }`; `acceptBoardInvite(boardId)` returns `{ ok: true, boardId }`. `boardInvitableFriends(boardId)` returns `InvitableFriend[]` and `myBoardInvites()` returns `BoardInvite[]`; `pendingBoardInviteCount()` returns a number (0 signed out) and throws on a database error, like the layout's other counts |
| `BoardInvite`, `InvitableFriend` | types | `domain/board-invites.ts` (F3): `{ boardId, boardName, inviterUsername, inviterDisplayName: string \| null, createdAt }` and `{ username, displayName: string \| null, state: 'invitable' \| 'invited' }`. Neither holds a user id |
| `acceptBoardInviteAction`, `declineBoardInviteAction`, `inviteToBoardAction`, `cancelBoardInviteAction` | server actions | `server/create-board.ts` (F3, F4). Each wraps the matching `server/board-invites.ts` function and returns `{ ok: true }` or `{ ok: false, error }` (`Fail` from `server/boards.ts`). `acceptBoardInviteAction(boardId)` mirrors `joinBoardAction`: `acceptBoardInvite`, then the spin-target draw for the caller, and returns `{ ok: true, boardId }`. **Revalidate on success only** (F4): accept and decline call `revalidatePath('/boards')` and `revalidatePath('/', 'layout')` (the nav badge, and the upload sheet's destinations after an accept); invite and cancel call `revalidatePath('/boards/<id>')` for a valid uuid. A failure revalidates nothing; the client's `router.refresh()` re-reads a stale row, so a bad id cannot make the server refresh arbitrary paths. Invite and cancel take `(boardId, username)`; the creator-only and friend checks are the RPC's |
| `drawTargetAction`, `setTargetAction`, `startSwapAction`, `TargetResult` | server actions, type | `server/targets.ts` (B5). Each calls `getUser()`, Zod-validates and returns `{ ok: true }` or `{ ok: false, error }` with `error` one of `not_allowed`, `locked`, `invalid`, `unavailable`. `drawTargetAction({ boardId, memberId })` calls `set_member_target` with the Board's `assign_mode` (`spin`, `self` or `swap`) and no ref: SQL draws from `board_prompts`. `setTargetAction({ boardId, memberId, ref })` is `creator` mode only; the ref is checked against the pool and only the ref is sent. `startSwapAction({ boardId })` calls `start_swap`. Rules and errcodes: [Targets and Blind Swap](#targets-and-blind-swap) |
| `boardTargets`, `boardPool`, `BoardTargets` | functions, server-only; type | `server/board-queries.ts` (B5), read under RLS, throw on a database error. `boardTargets(boardId, viewerId)`: the members with their target, name (via `board_member_names`) and whether they have a Board Shot, plus whether the swap started and who the viewer spins for (their own `board_swaps` row); `null` when the Board is absent. `boardPool`: the pool for the creator's editor, read from `board_prompts` |
| `MemberTargets`, `MEMBER_TARGETS_COPY`, `PoolDeck`, `TargetMember`, `TargetViewMode` | component, const, types | The Targets section of `/boards/[id]` (B5): one card per member and, on a Blind Swap Board, the Start the swap panel; `domain/member-targets-model.ts` is the pure model (copy, which action each viewer sees, card order, name fallback: display name, username, "Member N"). Design: [B5 spec](../../../docs/design/specs/B5-board-targets.md). Since B6 the page is built around it: `mode` may be `null` (a Board with one shared target: a "Members" section, cards with a name, progress and frames only), and an optional `progress` prop adds "*k* of *n*" and the frame slots, with the viewer's first empty frame as the Post frame (open Board only) |
| `myBoards`, `boardDetail`, `boardInviteCode`, `boardCells` | functions, server-only | `server/board-queries.ts`, read under RLS, throw on a database error. `myBoards()`: the user's Boards, open first, then closed, each newest first. `boardDetail(id)`: one Board (since B7 also `targetMode` and `gridSize`; since B9 `extraCreditText`), or `null` when absent or not a member. `boardCells(boardId)` (B7): the Board's Bingo cells `{ id, position, text }` in `position` order (members read `board_cells`); the page treats a count other than `gridSize` squared as a failed read `boardInviteCode(boardId)`: the code, or `null` for anyone but the creator |
| `boardTimerEnd`, `boardRoster`, `boardNames`, `boardMemberName`, `boardRowExtras` | functions, server-only | `server/board-queries.ts` (B6), read under RLS, throw on a database error. `boardTimerEnd(boardId)`: the Board's timer end as an ISO instant (counted from creation, G8), or `null`. `boardRoster(boardId)`: every member with their name, for a Board with one shared target (the separate modes get theirs from `boardTargets`). `boardNames(ids)`: the Boards in `ids` the user is a member of, with names; the lightbox route uses it to name a Shot's Board walls. `boardMemberName(boardId, userId)`: a member's display name as the Board sees it, or `null`. `boardRowExtras(viewerId)`: per Board id, the target mode, Shots each, the viewer's target and how many Board Shots they posted, for the Boards list row |
| `closeBoardAction`, `leaveBoardAction`, `removeMemberAction` | server actions | `server/board-actions.ts` (B6). Each returns `{ ok: true }` or `{ ok: false, error: BoardError }`. `closeBoardAction(boardId)` wraps `closeBoard`. `leaveBoardAction(boardId)` reads the signed-in user's id on the server and calls `removeBoardMember(boardId, me)`, so a client never names whom to remove. `removeMemberAction({ boardId, userId })` Zod-parses and wraps `removeBoardMember`; the RPC also rotates the Board code (DL-0045). The database re-checks every rule |
| `BOARD_PAGE_COPY`, `boardActions`, `parseBoardView`, `progressLabel`, `memberName` | const, functions | Pure (`domain/board-page-model.ts`, B6; `memberName` is from `member-targets-model.ts`). `boardActions({ viewerId, ownerId, closed, swapStarted, grid? })` says which header controls and Options rows show (Post shot, hidden when `grid` is true because a Bingo Board posts from a Prompt so the Shot marks it, Invite, Regenerate link, Members, Close board) and gives Leave and Remove `{ show, blocked }`, where `blocked` is the reason while an open Board's swap runs. `parseBoardView(value)` is `mine` only for the string `mine`, else `members`. `progressLabel(count, required)` is "2 of 3", capped at `required`. `memberName(userId, viewerId, members)` is "You", the display name, the username, or "Member N" by join order when both are missing (DL-0055). `board-page-model.ts` also holds `wallGroups`, `boardRowMeta`, `boardShotHref` and the error copy; they are not exported |
| `BoardWall`, `MembersPage`, `MemberRow` | components, type | The Board page's wall section (server: help line, Members and My shots tabs, groups per target or one flat grid, empty and failed states; thumbs use shots' `ThumbGrid` items; since B7 `mode` may be `'grid'` and a `grid` prop `{ size, cells }` makes the Members tab one group per member with a small read-only card, "*k* of *n* marked" line and that member's thumbs, and My shots empty reads "Tap a prompt on your card to post one." with **Go to your card**) and the Members page body (client list with Remove and an inline confirm). `BoardOptions` and `MemberList` are internal client islands |
| `guessView`, `guessOptions`, `GUESS_COPY`, `guessErrorCopy`, `GuessView`, `GuessResult`, `GuessError`, `GuessLesson` | functions, const, types | Pure (`domain/guess-model.ts`, B8). `guessView({ viewer, boardContext, techniques, lessons, guess })` is `null` unless the viewer is `other`, the Shot was opened from a Board wall and the tags match at least one catalog lesson; otherwise `open` (the options, no answer) or `revealed` (right or wrong, the viewer's guess, the answer). `guessOptions(techniques, lessons)` lists every lesson of the tagged course(s), grouped by course, in catalog order. `GUESS_COPY` and `guessErrorCopy` are the section's copy. Design: [B8 spec](../../../docs/design/specs/B8-guess-technique.md) |
| `guessTechniqueAction` | server action | `server/guess.ts` (B8). `getUser()`, Zod (`shotId` uuid, `technique` a lesson slug), then one insert into `technique_guesses`; RLS decides whether the member may guess. Returns `{ ok: true }` or `{ ok: false, error }` with `error` one of `unauthenticated`, `invalid`, `not_guessable` (`42501`), `server_error`. A `23505` (guessed in another tab) is `ok`: the stored guess wins. Calls `refresh()` so the open page re-renders. Never decides right or wrong and never returns the answer |
| `myGuess` | function, server-only | `server/guess-reads.ts` (B8). `myGuess(shotId)`: the signed-in viewer's own guess slug or `null`; throws on a database error. Kept out of `guess.ts` because every export of a `'use server'` file is a public endpoint |
| `GuessTechnique` | component | The Guess section in the shots lightbox (B8, client island): a radio list of the options, **Submit guess**, "Checking…", the error states and, once guessed, right or wrong with the answer. The page passes it to the lightbox's `guessSlot`, because shots never imports challenges |
| `BOARD_COPY` | const | The Boards page copy (`domain/board-form-model.ts`, which also holds the form's pure model: since B9 `BoardFormState.extraCredit`, `setExtraCredit(state, on)`, which only a Weekly form accepts, and `extraCreditIntent(state)`, which is `true` for Weekly with the switch on, else `null`; `setTemplate` clears the switch when leaving Weekly)). Also exported from `client.ts` with `boardMeta` and `memberLabel` |
| `BingoGrid`, `bingoCard` | component, function | B7. `bingoCard(input)` (`domain/bingo-grid-model.ts`, pure) turns the Board's cells and its Shots (`{ id, ownerId, cellId }`, posting order, from shots' `boardShotOwners`) into a card for one member: cells in position order with state `marked` or `empty`, an `href`, an accessible name, marked count, lines (through `bingoProgress`), `fullCard`, headline, summary and help. Only the member's own links mark, the first Shot posted per cell is the cell's Shot, and a Shot with no cell marks nothing. `BingoGrid` renders it: `variant="own"` is the viewer's `<section id="card">` ("Your card": an `<ol>` of links in row order, post for an empty cell, the Shot for a marked one, plain text when the Board is closed) and `variant="small"` is another member's card on the wall, with no links. Design: [B7 spec](../../../docs/design/specs/B7-bingo.md) |
| `BoardForm`, `BoardList`, `BoardHeader`, `InviteSheet`, `JoinBoard`, `JoinInvalid` | components | The New board form (template step, settings, target wheel, **Create and invite**); the Boards list (since F4 it takes `invites`, `acceptInvite` and `declineInvite` and renders `BoardInvites` above the list); the Board header (since B9 it takes `extraCreditText` and shows an "Extra credit (optional):" line under the target, as text, when set); the invite sheet (since F4 its dialog is named "Invite friends": the friends section, then "Or share the invite link" with Share with copy fallback, Copy and regenerate; new props `friends` (`InviteFriendRow[] \| null`, null when the read failed), `invite` and `cancelInvite`); the join page body and its invalid-code message. Design: [B4 spec](../../../docs/design/specs/B4-board-create-join.md), [F4 spec](../../../docs/design/specs/F4-board-invites.md) |
| `BoardInvites`, `InviteFriends` | components, internal | F4, not exported from `index.ts` (reached through `BoardList` and `InviteSheet`; both are client). `BoardInvites` (`ui/BoardInvites.tsx`): the `/boards` status line (always in the DOM, `role="status"`) and, with at least one invite, the Invites section, newest first, with **Join** (opens the Board) and **Decline** per row; no optimistic updates, the row leaves on `router.refresh()`. `InviteFriends` (`ui/InviteFriends.tsx`): the friends section of the sheet, A to Z by username, **Invite** or "Invited" with **Cancel** in place, the empty state linking to Friends, and a load-failed message that leaves the link block working. Design: [F4 spec](../../../docs/design/specs/F4-board-invites.md) |
| `BOARD_INVITE_COPY`, `settleInviteResult`, `settleInviteCall` and the rest of `domain/board-invite-model.ts` | const, functions, internal | F4, pure, not exported from `index.ts`. `BOARD_INVITE_COPY` holds every static string of the F4 spec. `settleInviteCall(call, online)` runs one action and never throws: `offline` when the browser is offline (no call) or the call rejects, else the result from `inviteResultOf(error)`. `settleInviteResult(action, result, { subject, id, ids, boardId })` returns the whole UI plan as an `InviteSettlement`: navigate to `/boards/<id>` on a successful join, the live-region status or the row alert, whether to `router.refresh()` (on `ok`, on `invalid`, and on `forbidden` for the creator's actions), and the focus plan (`nextFocusAfterLeave`: the next row, else the previous, else the heading). Also `inviteResultMessage`, `inviteButtonName` (visible label first, WCAG 2.5.3), `inviteRowName`, `inviteRowText`, `inviterName`, `sortInvitableFriends`, `sortBoardInvites` and `boardInviteCountName` ("Boards, 1 invite") |

B7 modules not exported from `index.ts`: `domain/bingo-grid-model.ts` also holds `BINGO_COPY` (card, scroller and announcement strings; the form's strings are in `BOARD_COPY.form`, the wall's in `BOARD_PAGE_COPY`), `postCellHref(boardId, cellId)` (`?post&board=<id>&cell=<id>`, the contract with shots' `cellFromSearch`), `cardShotHref(boardId, shotId)` (`/shots/<id>?from=board:<id>:card`), `lineNames(lines)` ("Row 1 · Column 3": rows, columns, then the two diagonals), `bingoGroupLine(card)` and `announcement(prev, next)` (what the live region says after a new mark: "*Prompt*, marked.", plus "Line! *lines*." or "Full card."; `null` when nothing is new). `BingoCardHead` (`ui/`, client) holds the headline, summary, help line and the one `role="status"` region: after a refresh it compares the previous card with the new one, announces the first new mark and fades a new headline in; the card scroller in `BingoGrid` is always a focusable region named "Your card". `board-form-model.ts` gained `gridSize` in the form state, `setGridSize`, the `grid` field, `poolHelper` and `poolTooFew`, and `boardMeta(…, 'bingo', size)` ("2 members · Photo Bingo · 3 × 3"). `validateBoardForm` takes the client's distinct-prompt count as an optional fourth argument so the card size errors before submit.

## Client entry (`client.ts`)

Client-safe ([DL-0034](../../../docs/ai-methodology/decision-log.md), widened by [DL-0051](../../../docs/ai-methodology/decision-log.md)).
`index.ts` does not re-export it, so server code never loads IndexedDB modules. It re-exports:

- pure copy and labels: `BOARD_COPY`, `boardMeta` and `memberLabel` from `domain/board-form-model.ts`, and `DECK_COPY`
  from `domain/deck-editor-model.ts`, so an error boundary can use Board or deck copy without pulling in `server/`;
- the browser-only spin queue from `client/spin-queue.ts`: `enqueueSpin`, `pendingSpins`, `syncSpins`, `idbSpinStore`,
  `nextDelay`, `RATE_LIMIT_HOLD_MS`, `SPIN_QUEUE_EVENT` and the types `QueuedSpin`, `SpinQueueChange`,
  `SpinQueueStore`, `SyncResult`;
- the browser-only deck cache from `client/deck-cache.ts`: `cacheOwnDecks`, `readOwnDecks`, `clearDecks`,
  `forgetOthers`, `rememberOwner`, `lastOwner`, `forgetOwner`, `clearOnSignOut`, `idbDeckStore` and `DeckCacheStore`.

`client.ts`, and everything it reaches, must not import `server/`, `ui/`, `next/*`, `server-only` or Supabase, type-only
imports included; `tests/unit/challenges/client-entry.test.ts` fails if it does. Shots' upload sheet and the `/me`
Log out form import it.

`DeckPicker` (the Spin page's Change decks picker, own decks beside built-in) is used by `SpinView` and is not exported from `index.ts`. `SpinDeck` and `DrawDeck` carry an optional `own: true`: for an own deck `draw` writes the bare Prompt uuid as the ref, so `spins.prompt_ref` holds the uuid and `prompt_text` the snapshot.

`domain/past-spins.ts` (`pastSpinFrames`, `pastSpinCountText`, `pastSpinName`) holds the row's pure logic and is not exported from `index.ts`. `finishSpinSave(router, id)` (`domain/spin-model.ts`, not exported) pushes `/spin/<id>` and then refreshes the router, so the `(app)` layout re-reads the spins and the upload sheet lists the new one.

## Offline spinning (S7)

Browser-only modules in `client/`; each takes its store as an argument and has an IndexedDB default, so unit tests use a
`Map`. Decision and residual risks: [DL-0030](../../../docs/ai-methodology/decision-log.md).

| Store (idb-keyval) | Holds | Cleared |
|---|---|---|
| `photo-academy-spins` / `queue` | One `QueuedSpin` per spin id: the validated `spinBodySchema` body, `owner`, `queuedAt`, `attempts`, `nextAttemptAt`. Writes fire the window event `pa-spin-queue-change` with `detail.kind` `enqueued`, `updated` or `removed` | When a spin syncs or is refused for good |
| `photo-academy-decks` / `decks` | One entry per owner (`owner:<id>`: that owner's `SpinDeck`s) and `last-owner`, the account verified by the last signed-in page | Log out clears both (`clearOnSignOut`, at most 1 second); every signed-in layout mount runs `forgetOthers` |

- **Queue:** `enqueueSpin` parses the body with `spinBodySchema` (an invalid body throws and stores nothing) and keeps one
  item per id. `syncSpins` posts one owner's due spins oldest first to `POST /api/spins`; another owner's items are
  never read or sent. Answers: 2xx with a string `id` removes the item; a final 4xx (any but 401, 408, 429) removes it;
  a thrown fetch, 408 or 5xx backs it off (5 s doubling to 5 minutes) and stops, with no give-up cap; 401 stops and
  keeps the item; 429 holds it 10 minutes and stops. The request uses `redirect: 'manual'` because `src/proxy.ts`
  redirects a signed-out POST, and a redirect counts as 401. The route's idempotent insert means a replay after a lost
  answer stores one row; it can meet the hourly cap and wait out the 10-minute hold.
- **Order:** `shots/client/flush.ts` `runOnce` runs the spin sync, then the upload flush, on every trigger; the
  `UploadSheet` passes `syncSpins` and `queuedSpinIds` in ([shots README](../shots/README.md#client-pipeline-client)).
- **`/offline`** (`src/app/offline/page.tsx`): server-renders the built-in decks (`decksForDevice` with no device) and
  renders `OfflineSpinView`, which adds the last owner's cached own decks, or says they appear online. Shoot this
  queues the spin for the last owner; with none it says to sign in online first and queues nothing. The page reads no
  session, has no `next/link` and no lesson link, and has no upload sheet.
- **Warm `/spin`:** Shoot this with no connection, or a thrown fetch, queues the same body (`shootSpin` in
  `domain/spin-model.ts`) and shows "Saved on this phone. Syncs when you're back online." without navigating. A server
  answer is final and is never queued.
- **Service worker:** `public/sw.js` caches `/offline` and its `/_next/static/*` files only ([DL-0030](../../../docs/ai-methodology/decision-log.md),
  [architecture](../../../docs/engineering/architecture.md)).

## Deck files

`content/decks/<slug>.yml`; the slug is the file stem and matches `^[a-z0-9]+(-[a-z0-9]+)*$`.

- **Static deck:** `title` (60 characters at most), `kind` (`prompt` or `modifier`), `summary` (160), `prompts`
  (1 to 200 of `key`, `text` (120), optional `phoneText` (120)). Keys match the slug pattern and are unique in the deck.
- **Lessons deck:** `source: lessons`, `kind: prompt`, optional `overrides` keyed by lesson slug (text 120). One Prompt per
  catalog lesson, key = lesson slug with `/` as `--`, default text "Find {lesson title} in the wild". An override for
  an unknown lesson fails.
- Shipped: `colours`, `subjects`, `modifiers` (a modifier deck) and `find-the-lesson-in-the-wild`.

## Routes

| Route | Shows |
|---|---|
| `/offline` | Public offline page (`src/app/offline/page.tsx`): the built-ins spinner, the last owner's cached own decks and Try again; reads no session ([Offline spinning](#offline-spinning-s7)) |
| `/spin` | The spinner (draw, Add a twist, timer, Change decks, Shoot this), the Active spin card when a timed Spin is running, Recent spins with thumbnails |
| `/spin/[id]` | One Spin: Prompt, twist, timer, date, an Open the lesson link and the spin wall (the caller's Shots on it, with "Outside time" labels); an absent or foreign id is `notFound()` (RLS). The route composes challenges' `SpinDetail` with shots' `SpinWall` and passes the wall in, because the contexts never import each other |
| `/spin/decks` | The deck list: built-in decks with Copy, own decks with links to edit, New deck. Reached from the picker's Manage decks link |
| `/spin/decks/[id]` | The own-deck editor; an absent, malformed or foreign id is `notFound()` (RLS). Has its own `error.tsx` and `not-found.tsx` |
| `POST /api/spins` | Saves one Spin (`src/app/api/spins/route.ts`) |
| `/boards` | The user's Boards (open first, then closed) and **New board**; an empty state when there are none. Since F4, an **Invites** section above the list when the user has pending Board invites (`myBoardInvites`; a failed read only leaves the section out) |
| `/boards/new` | The New board form: Weekly (default), Plain, Blind Swap or Photo Bingo, then settings and **Create and invite**; Weekly has an **Add extra credit (optional)** switch, off by default (B9). Photo Bingo adds a **Card size** choice (3 × 3, 5 × 5) and a count of the decks' different prompts, and hides Challenge, the Target reel and Shots each |
| `/boards/[id]` | The Board page (B6): name, meta, Ends or Closed, the countdown while a timer runs, the target and, on a Weekly Board with extra credit, the "Extra credit (optional):" line, **Invite** (creator, until a swap starts), **Post shot** (`?post`, open Board), an **Options** panel (Invite link, Regenerate link, Members, Close board, Leave board, each by role and state), the Targets or Members section with progress and frame slots, and the wall. `?invite` opens the invite sheet (since F4 it also reads `boardInvitableFriends`; a failed read leaves the friends list out and the link works) and `?invite=regenerate` opens it with the regenerate confirm expanded; `?view=members` (default) or `?view=mine` picks the wall tab. A non-member gets `notFound()` (RLS). A failed wall read leaves the page up with a retry link. On a Photo Bingo Board (B7) **Post shot** is hidden, the targets slot holds the viewer's card (`BingoGrid`, `#card`) instead of `MemberTargets`, a failed cells read shows the route's error page, and a failed wall read leaves the card with "Couldn't load your marks." and **Try again** |
| `/boards/[id]/members` | Members (B6): each member with "Creator", "You" and "*k* of *n*"; the creator gets **Remove** on every other row, blocked while an open Board's swap runs. Same `notFound()` and loading behaviour as the Board page |
| `/boards/join/[code]` | The join preview after sign-in (`joinBoardPreview`) and **Join board**; a wrong, regenerated, closed or full code shows one generic message. A signed-out visitor goes to `/login?next=…` ([sign-in `next`](../../../docs/engineering/architecture.md)) |

A draw is local and unsaved until Shoot this; only Shoot this calls `POST /api/spins`. Spin loading and error states
are in `spin/loading.tsx` and `spin/[id]/{loading,error,not-found}.tsx`.

## Saving a Spin

`POST /api/spins` shares `handleUploadPost` with the upload routes (`src/app/api/uploads/respond.ts`): same-origin
check first, then JSON parse, then `createSpin`. `createSpin` order: Zod validation, `getUser()`, `owner` must equal
the signed-in user, then the catalog check, then the insert.

- **Catalog check:** every built-in ref (`<deck>/<key>`) must name a Prompt in the built-in decks (loaded with the
  catalog, so lessons-deck refs work) and the text must equal that Prompt's `text` or `phoneText`. User uuid refs are
  not checked, by design: RLS keeps a user Prompt owner-only.
- **Idempotent:** the insert is `on conflict (id) do nothing`, so a retry with the same client id stores one row and
  answers ok.
- **Error mapping:**

| Cause | `error` | Status | Retry |
|---|---|---|---|
| Bad body | `invalid` | 400 | no |
| No session | `unauthenticated` | 401 | no |
| `owner` is not the signed-in user, or Postgres `42501` | `forbidden` | 403 | no |
| Unknown built-in ref, or text that does not match it | `unknown_prompt` | 400 | no |
| Postgres `53400` (60 spins per hour) | `rate_limited` | 429 | later |
| Postgres `23514` (a CHECK bound) | `invalid` | 400 | never: retrying cannot help |
| Catalog read or other database failure | `server_error` | 500 | yes |

## Own decks

Own decks are `decks` and `prompts` rows ([Owned tables](#owned-tables)); the built-in decks stay content. The seven actions share one order: Zod validation (no database call on bad input), `getUser()`, then the write through the user's own client. RLS decides ownership, so another user's id matches 0 rows. Each action calls `revalidatePath('/spin', 'layout')` on success.

| Postgres cause | `error` |
|---|---|
| `53400` (deck or Prompt cap) | `limit_reached` |
| `42501`, or 0 rows changed or deleted | `not_found` |
| `23514`, `22001`, `23502` | `invalid` |
| anything else | `server_error` (logs the code only) |

- **Copy:** `copyBuiltinDeck({ slug })` loads the built-in decks, then inserts one `decks` row (title as name, `kind`, `copied_from` = slug) and one bulk `prompts` insert using the camera `text`, never `phoneText`. If the Prompts insert fails, a compensating delete removes the new deck so no empty copy is left; a failed cleanup is logged by code. An unknown slug is `not_found`; a failed catalog read is `server_error`.
- **Spins keep working:** `createSpin` does not check user refs (spins are owner-only), and a spin stores a snapshot, so deleting a deck leaves past spins readable.
- Logs carry `{ code }` or an error name only, never a database message or row data.

## Golden hour card

Sun times are computed in the browser from in-repo maths; the card makes no network call except the Save and Clear
actions the learner taps ([DL-0005](../../../docs/ai-methodology/decision-log.md), [DL-0032](../../../docs/ai-methodology/decision-log.md)).
Domain modules, none exported from `index.ts`:

- `domain/sun.ts`: `sunDay({ year, month, day }, lat, lon)`, NOAA-style maths with no dependency. Altitudes: sunrise
  and sunset -0.833 degrees, golden hour -4 to +6, blue hour -6 to -4. An event the sun does not reach is `null`, and
  an interval missing either end is `null` (no half intervals). `polar` is `'day'`, `'night'` or `null`. Accuracy is
  within about 2 minutes of USNO's published values.
- `domain/location.ts`: `roundCoords` rounds to 0.1 degree (about 10 km) and returns `null` for non-finite or out of
  range input. `readExactLocation(geo)` makes one `getCurrentPosition` call, rounds inside the callback so raw
  coordinates never leave it, uses a 10 s timeout and `maximumAge` of 10 minutes, and resolves `ok`, `denied` or
  `unavailable`. The module has no imports.
- `domain/golden-hour-model.ts`: the pure view model. The position chain is exact location, then session pick, then
  saved Home zone, then browser zone, then the picker; every zone source is "approx.". `zonedSunDay` picks the solar
  day whose noon falls on today's civil date in the zone (a day off for zones far from their longitude, such as
  Apia). `cardReducer` is the card's state machine; a result applies only if it is still the latest request.
  Zone lookups are passed in, so the model never imports `identity`; the card passes the functions from
  `@/domains/identity/client` ([DL-0034](../../../docs/ai-methodology/decision-log.md)).

Privacy rules: `navigator.geolocation` is touched only in the "Use my exact location" click handler. The rounded
pair stays in component state: never stored, logged, put in a URL or sent. Denied or unavailable keeps the zone
result. A picked zone is React state ("picked for this visit") until "Save as my home zone". Known limit: at high
latitude a window with a missing end shows as "None today".

## Owned tables

`decks`, `prompts` and `spins`, all owner-only ([data model](../../../docs/engineering/data-model.md#challenges-tables),
[ADR 0030](../../../docs/adr/0030-decks-as-content-and-spin-snapshots.md)).

`boards`, `board_members`, `board_codes` and `board_cells` (B2): members read; only the RPCs write, except the owner
setting `closed_at`; the Board code is readable by the owner only
([data model](../../../docs/engineering/data-model.md#boards-tables),
[ADR 0036](../../../docs/adr/0036-board-membership-and-board-reads.md)). `board_prompts` (members read, the pool
snapshot) and `board_swaps` (a member reads only the row where they are the spinner) were added by B5, and
`boards.swap_started_at` with them; only RPCs write them. `board_invites` (F3): one pending invite per Board and invitee; RLS on with no policy and no client grant, so it is read and written only through the invite RPCs, which speak usernames and never return a user id ([data model](../../../docs/engineering/data-model.md#board-invites-tables), [ADR 0038](../../../docs/adr/0038-friends-and-direct-board-invites.md)). `technique_guesses` (B8): one guess per member per Shot, final once made (no update or delete); only the guesser
reads it, the Shot's owner reads none, and `private.shot_guessable` gates the insert
([data model](../../../docs/engineering/data-model.md#publictechnique_guesses)). B7 adds no table or migration: a Bingo mark is derived from `shot_links.board_cell_id`, and `create_board` already took the cells (B2).

- `domain/limits.ts` holds the bounds the migration enforces (CHECKs and triggers): deck name 60, Prompt text 120,
  Prompt ref 200, deck slug 100, 50 decks per owner, 200 Prompts per deck, 60 spins per hour, `spun_at` within 30 days
  back and 5 minutes ahead, timer 24 hours. Change the constants and the migration together. The spin and deck bounds are not
  exported from `index.ts`.
- The Board bounds (G7) are exported: name 60, 12 members, 20 open Boards per owner, timer 5 to 1440 minutes, end
  date within 31 days, at most 11 decks, a deck ref at most 100 characters (`MAX_DECK_REF_LENGTH`), Shots required 1
  to 10 (default 3), Weekly 7 days, Bingo 3 or 5. B2 enforces them as CHECKs and in the RPCs (member and open-Board
  caps are in `join_board` and `create_board`, under advisory locks, not triggers).

`admin_boards_created(p_user_id)` (PRD 8): an admin-only `security definer` count of `boards` by owner for the delete confirmation; `42501` for a non-admin ([data model](../../../docs/engineering/data-model.md#admin-accounts-prd-8), [ADR 0040](../../../docs/adr/0040-admin-account-management.md)). Export `adminBoardsCreated(userId)` (server-only, `server/admin-boards-created.ts`) calls it with the caller's own client and returns `{ status: 'loaded', count }` or `{ status: 'error' }`, never a fake zero (it accepts a numeric string for the bigint and rejects anything not a safe non-negative integer; logs the code only). `/admin/users` passes it to identity's delete dialog through the route (4.4).

## Board RPCs

`server/boards.ts` wraps the six RPCs in the [data model](../../../docs/engineering/data-model.md#rpcs). The database
re-checks every rule; the wrappers validate at the boundary and map errcodes to `BoardError`:

| Errcode | `error` |
|---|---|
| `P0001` `board_code_invalid` | `board_code_invalid`: the one join failure (wrong, regenerated, closed or full) |
| `P0001` `board_owner_cannot_leave` | `owner_cannot_leave` |
| `P0001` `swap_started` | `swap_started` (B6) |
| `P0001` `board_invite_invalid` | `board_invite_invalid` (F3): every invite failure |
| `42501` | `forbidden` (also a Board that does not exist) |
| `53400` | `limit_reached` |
| `23514`, `23505` | `invalid` |
| anything else | `server_error` (logs the code only) |

`joinBoardPreview` returns `board: null` for a malformed code or any code that would not let the caller join, and
`joinBoard` answers a malformed code with `board_code_invalid` without calling the database. RPC parameters are
`p_`-prefixed; `domain/board-rpc.ts` builds them and `tests/db/board-rpcs.test.ts` calls every RPC with the same
mappers. Never log a Board code or a database message.

The four B5 RPCs (`set_board_pool`, `set_member_target`, `start_swap`, `board_member_names`) are not in `server/boards.ts`:
`server/target-draw.ts` and `server/board-queries.ts` call them with the typed `Database` argument types, and map their
errors as in [Targets and Blind Swap](#targets-and-blind-swap). `remove_board_member` also answers `P0001`
`swap_started` while an open Board's swap has started (B5's migration), which maps to `swap_started` here (B6). The database
is the enforcement for the Blind Swap lock on leaving and removing; the B6 UI block (a disabled row with the reason) is a courtesy.

## Board invites

The creator invites an accepted friend by username; the friend accepts or declines
([data model](../../../docs/engineering/data-model.md#board-invites-tables)). The wrappers in `server/board-invites.ts`
reuse `mapError`, `fail` and `signedIn` from `server/boards.ts`. `42501` maps to `forbidden`.

- **One error for every refusal.** An unknown username, a non-friend, a member, a closed Board, a started swap and a
  full invite list are all `board_invite_invalid`, so nothing confirms whether a username exists (F1's lookup limit is
  not involved). Cancel and decline are no-ops on a missing row.
- **Both join paths share `private.add_board_member`** (DL-0053): the open, swap-started and 12-member rules and the
  Board lock live there, so an invite cannot admit someone the link would refuse. `join_board` keeps its signature
  and its one `board_code_invalid`. Joining by the link deletes your pending invite.
- **Only the creator invites** (G6), at most 11 pending invites per Board, and a removed member can be invited again
  (G7).
- **A stale invite is hidden, not deleted.** `myBoardInvites` and `pendingBoardInviteCount` show only invites whose
  Board is open with no swap started, whose inviter is still the creator and still a friend, and whose invitee is not
  a member. Unfriending deletes the invites between the two.
- **The UI (F4)** reads through these wrappers in the `(app)` routes: `/boards` calls `myBoardInvites`, the Board page
  calls `boardInvitableFriends` with the code, and the `(app)` layout calls `pendingBoardInviteCount` for the Boards badge
  (`CountBadge`, hidden at zero, fail-soft). The section shows only for the creator of an open Board with no swap
  started (B6 `boardActions`, unchanged). Client props carry usernames, display names and Board ids only, never a user id.
  Every refusal reads "This invite is no longer valid." and the row leaves on refresh.

## Targets and Blind Swap

B5 ([DL-0049](../../../docs/ai-methodology/decision-log.md)). The targets and the Blind Swap pairing are written only
by RPCs, which draw in SQL from the Board's `board_prompts` snapshot, so no action or client supplies a target's text.
The actions call them directly (`server/target-draw.ts` holds the shared steps; it is internal because every export of
a `'use server'` file is a public endpoint).

| `assign_mode` | Who sets a target | Rule |
|---|---|---|
| `spin` | The member (their own, once), or the creator for anyone | Drawn in SQL; the creator's re-spin stops once the member has a Board Shot. `createBoardAction` and `joinBoardAction` draw at create and join |
| `creator` | The creator | Picked from the pool; editable until the member has a Board Shot |
| `self` | The member | Taps Spin my target once |
| `swap` | The spinner paired to the member by `start_swap` | Taps Spin a target for the member once; the pairing is never shown (G4) |

- **Decks:** only built-in decks are drawn (D1). A user deck uuid in `deck_refs` is ignored, so no one's own deck is read to draw for another member.
- **No repeats while prompts remain** (D6): the SQL draw prefers a Prompt no other member holds, and repeats only once
  every Prompt is held. `creator` mode is not checked.
- **The owner's draw re-snapshots the pool** if the Board has no pool (`pool_empty`), by calling `set_board_pool` once
  and drawing again, so a Board whose first snapshot failed recovers on the owner's next tap. A non-owner gets
  `unavailable`.
- **Blind Swap:** the creator taps **Start the swap** with 2 or more members; joining then closes, and no member can be
  removed or leave while the Board is open. With 2 or 3 members the pairing can be worked out, which is accepted;
  G4 holds from 4.
- **Errcode map:**

| Postgres cause | `error` |
|---|---|
| `42501` | `not_allowed` |
| `P0001` `target_locked`, `swap_started` | `locked` |
| `P0001` `pool_empty` (after the owner's one re-snapshot), `pool_set`, `40P01`, any other failure | `unavailable` |
| `23514`, `22P02`, bad input | `invalid` |

`drawTargetAction` on a `creator`-mode Board answers `not_allowed`; the creator's Spin in the editor only picks from the
pool list in the browser, and Save calls `setTargetAction`. Names come from `board_member_names`; a member with no
`display_name` shows as their username, or "Member N" by join order if that is missing too (D7, replaced by DL-0055). The `identity` context owns `display_name` and the Me field.

## Rules

- **Board Options mute slot (N4):** `BoardHeader` and `BoardOptions` take an optional `mute` node, which the Board page fills with identity's `BoardMuteSwitch`, so challenges never imports identity `ui/`. `BoardHeader` passes it only for an open Board; a closed Board shows no mute row. The switch's state is `boardMuted`, `setBoardMuted` ([identity README](../identity/README.md)).

- **Board rules are pure and advisory** (`domain/boards.ts`, `domain/bingo.ts`): they give the UI its messages; the
  database enforces. `tests/fixtures/board-settings.ts` is the shared contract: `VALID_BOARD_SETTINGS` and
  `INVALID_BOARD_SETTINGS` (from `boardSettingsFixtures(now)`) are replayed by B2 against its CHECKs, triggers and
  `create_board`; `INVALID_BOARD_INPUT` is parse-only.
- **Guess the Technique is a game, not access control** (B8, DL-0047). The tags and EXIF are hidden in the UI only: a
  co-member can still read them through the API. A guess is readable by its guesser alone and the owner never sees
  counts. The database stores any well-formed lesson slug; right or wrong is computed in `guessView` from the Shot's
  tags. The section shows only on another member's Shot opened from a Board wall; a missing or malformed `from`
  falls back to the Shot's first Board wall (`lightboxModel`), so it still shows. Members keep guessing on a closed
  Board.
- **Extra credit is display only** (B9, glossary): a Weekly Board stores at most one twist (`extra_credit_ref`/`_text`), shown on the header. It never counts toward "shots each" and no Shot links to it. Open question for the owner: the `modifiers` deck includes "Take only one shot" and "Take three shots from three distances", which read oddly as extra credit.
- **The Board timer never closes a Board** (G8): a Board is closed only by `closed_at` or by `ends_at` being reached.
  `timeUp` is display only.
- **Built-in decks are content, not rows** (G1 in the [Spin Blueprint](../../../docs/planning/completed/261016d_spin.md)).
  A spin stores a Prompt ref plus a text snapshot, so changing a deck never rewrites history.
- A spin stores `prompt_ref` plus `prompt_text` (and the modifier pair), with no foreign key to `prompts`, and is never
  updated or deleted. Its id is client-generated so a sync retry is idempotent.
- A Prompt ref is `<deck>/<key>` or a user Prompt uuid. Authored keys cannot contain `--`, so a generated lesson key
  never collides with an authored one.
- YAML is parsed with `yaml` 2.9.1: core schema, unique keys, aliases and custom tags refused. Any failure reads
  `Invalid deck decks/<file>: …`. A non-`.yml` entry fails; symlinks are skipped; a missing `decks/` directory gives
  no decks.
- `loadBuiltinDecks` takes the lessons as a parameter so the context never imports `learning` (ADR 0014).
- It imports `server-only`; the barrel re-exports it, so client components may only `import type` from
  `@/domains/challenges`.
- `./run checks` loads the decks through `scripts/check-content.ts` and reports the count ("… 4 decks, 120 prompts ok").
- Content is read at runtime; `next.config.ts` traces `content/**` for `/spin/**` and for `/api/spins`, because
  `createSpin` reads the decks and catalog there too.
- **One status region per page:** `SpinTimer` takes an `announces` prop. On `/spin/[id]` the timer's own region says
  "Time's up." once, and only when the client clock saw the timer running at mount; a Spin that has already ended on
  load is not announced. On `/spin` the pinned card leaves it to `SpinView`'s region.

## Links

[Glossary](../../../docs/engineering/glossary.md) ·
[Design spec §4, §5 and §6](../../../docs/superpowers/specs/2026-10-15-photo-academy-design.md) ·
[S6 spec](../../../docs/design/specs/S6-own-decks.md) ·
[PRD 4 Spin](../../../docs/prd/04-spin.md) ·
[Spin Blueprint](../../../docs/planning/completed/261016d_spin.md) ·
[PRD 5 Boards](../../../docs/prd/05-boards.md) ·
[Boards Blueprint](../../../docs/planning/completed/261016g_boards.md) ·
[B5 spec](../../../docs/design/specs/B5-board-targets.md) ·
[B7 spec](../../../docs/design/specs/B7-bingo.md) ·
[B8 spec](../../../docs/design/specs/B8-guess-technique.md) ·
[B9 spec](../../../docs/design/specs/B9-weekly-extra-credit.md) ·
[F4 spec](../../../docs/design/specs/F4-board-invites.md) ·
[S7 spec](../../../docs/design/specs/S7-offline-spin.md) ·
[Friends Blueprint](../../../docs/planning/completed/261017c_friends.md) ·
[ADR 0038](../../../docs/adr/0038-friends-and-direct-board-invites.md) ·
[Decision log](../../../docs/ai-methodology/decision-log.md) (DL-0030, DL-0031, DL-0033, DL-0034, DL-0047, DL-0049, DL-0051, DL-0053)
