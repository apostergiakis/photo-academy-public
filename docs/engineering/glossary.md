# Glossary (ubiquitous language)

| Term | Context | Meaning |
|---|---|---|
| **Course** | learning | Ordered group of lessons with at least one capstone (e.g. Composition) |
| **Lesson** | learning | One technique or idea; Markdown in `content/` |
| **Assignment** | learning | A shooting task. Kinds: Drill, Checkpoint, Capstone |
| **Drill** | learning | Assignment covering exactly one lesson |
| **Checkpoint** | learning | Assignment mixing 2-4 lessons |
| **Capstone** | learning | Assignment covering lessons of its own course: usually all of them; a genre mini-capstone covers one or two |
| **Hard mode** | learning | Optional extra constraint on an assignment |
| **Self-check** | learning | 3 yes/no questions listed read-only on an assignment and in the lightbox; answers are not saved |
| **Read** | learning | A Lesson the learner marked with "Mark as read" (`lesson_progress`); never set by viewing the page |
| **Completed** | learning | An Assignment whose own linked Shots reached `shots_required` (`assignment_progress`); sticky, so deleting a Shot does not undo it |
| **Bookmark** | learning | A Lesson the learner saved to return to (`lesson_bookmarks`); lessons only, private to the learner, and removable |
| **Up next** | learning | The first visible Assignment not yet Completed, shown as the sidebar Up next card and the Learn home Continue card |
| **Figure** | learning | An image in a lesson body with its caption and Credit, declared in the lesson's `figures` frontmatter; photos and self-made SVG diagrams are Figures |
| **Diagram** | learning | A static, self-made explanatory graphic in a lesson (an SVG Figure or a server-rendered `embed` block) |
| **Demo** | learning | An interactive `embed` block in a lesson with a slider or other control, e.g. the aperture demo |
| **Credit** | learning | The record of who made a Figure, where it came from and under which licence; shown under the image |
| **Gear profile** | identity | The learner's device (`nikon-z30`, `phone`); selects tips and hides camera-only lessons |
| **Username** | identity | The learner's login name: 3-20 characters `a-z 0-9 _`, case-insensitive, unique. The app derives `<username>@users.invalid` for Supabase Auth; no real email is stored |
| **Display name** | identity | Optional name a user sets in Me ("Name on boards", 1-30 characters, `profiles.display_name`); co-members on a Board and friends (and the addressee of a Friend request you sent) see it, never anyone else. The sender of a request does not see it until it is accepted. Unset, co-members see the Username instead ("Member N" by join order only if that is missing too; DL-0055, ADR 0039). Not the Username |
| **Invite code** | identity | Shared secret (`INVITE_CODE`, server-only) the owner gives friends; required to create an account |
| **Friend** | identity | A member with an accepted `friendships` row with you. Found by exact Username, never by id; a friend sees your Username and Display name only |
| **Friend request** | identity | A pending `friendships` row from one member to another's exact Username. The addressee accepts or declines. A decline is silent: the requester keeps seeing "requested", and the decliner can undo it. Withdrawing a declined request marks it withdrawn, hidden from both sides ([ADR 0038](../adr/0038-friends-and-direct-board-invites.md), DL-0052) |
| **Shot** | shots | One uploaded photo (resized) with whitelisted EXIF |
| **Upload grant** | shots | A server-issued Shot id (`upload_grants` row) a user must hold before a Shot can be created under it; limited to 60 per hour |
| **Wall** | shots | A filtered view of shots (assignment wall, board wall, archive) |
| **Shared** | shots | Shot visible on Everyone tabs; private otherwise |
| **Everyone** | shots | The tab on an assignment wall (`?view=everyone`) listing other members' Shared, not hidden Shots, filterable by device (All, Camera, Phone) and shown without author names; your own Shots are under My shots (`everyoneWall`, `everyoneCount`) |
| **Report** | shots | A member's flag on another member's Everyone Shot, with one of four fixed reasons (`off_topic`, `personal_or_private`, `offensive`, `other`); it hides the Shot from Everyone at once (`reports`, `reportShot`). Only the admin sees it; the owner is never told who reported |
| **Admin** | identity | An account with `profiles.is_admin` true, set only by the owner's SQL. The admin manages accounts at `/admin/users` (create, reset password, rename, disable or enable) and reviews Reports at `/admin/reports` and sees reported Shots and reasons, never who reported. **Restore** puts a reported Shot back on Everyone; **Remove from Everyone** keeps it hidden, closes its Reports and leaves it in its owner's My shots (nothing is deleted) |
| **Disabled** | identity | An account with a Supabase Auth ban (`ban_duration` of 100 years, DL-0056), set by the admin's Disable and cleared by Enable. It cannot sign in, and app pages refuse it on the next request; everything it made (Shots, Boards, progress) stays. Shown as a status on `/admin/users`; the opposite is Active |
| **Deck** | challenges | A list of prompts (built-in or user-made); kind prompt or modifier |
| **Prompt** | challenges | One challenge text ("Something red") |
| **Prompt ref** | challenges | The stored pointer to a Prompt: `<deck>/<key>` for a built-in Prompt, a uuid for a user Prompt |
| **Modifier** | challenges | A constraint prompt ("from a low angle") |
| **Spin** | challenges | A random draw of a prompt (+ optional modifier, optional timer) |
| **Spin wall** | challenges, shots | The Shots a user posted to one Spin, shown on `/spin/[id]` under "Your shots"; owner-only |
| **Outside time** | challenges | Label on a Shot taken before its Spin started or after its timer ended; computed on read, the Shot stays on the Spin |
| **Board** | challenges | Shared challenge space with members, decks, targets and a wall |
| **Board code** | challenges | The join secret of a Board: 20 random hex characters in `board_codes`, readable by the Board's creator only and replaced by regenerating it or when the creator removes a member. The UI calls the link built from it "Invite link"; "Invite code" stays the sign-up secret |
| **Board invite** | challenges | An in-app invite from a Board's creator to one of their Friends (`board_invites`), accepted or declined by the friend, who then joins like any member. Distinct from the invite link, which carries the Board code and works for anyone who holds it. Joining by the link deletes your pending Board invite ([ADR 0038](../adr/0038-friends-and-direct-board-invites.md), DL-0053) |
| **Notification** | identity | One row in `notifications` for something another member did: a Friend request, an accepted Friend request, a Board invite or a Shot posted to a Board you are in. Written by database triggers, read through `my_notifications()` with names, never ids; own actions and declines raise none. Web Push is one way it reaches a device ([ADR 0041](../adr/0041-web-push-notifications.md)) |
| **Push subscription** | identity | One device's opt-in to Web Push (`push_subscriptions`): its endpoint on a browser push service and its keys, at most 10 per user. Readable by its owner and the server's dispatcher only; deleted when the push service says the device is gone |
| **Board mute** | identity | A member's choice, set with the "Mute notifications" switch in the Board's Options (open Boards only), to get no pushes for that Board's new shots (`notification_board_mutes`, only for a Board they are in). New shots still show in the notifications list |
| **Board member** | challenges | A user with a `board_members` row for a Board (the creator is the first); the audience for that Board's Shots. Joins with the Board code, can Leave, and is removed by the creator |
| **Target** | challenges | The prompt a board member is shooting for |
| **Twist** | challenges | User-facing name for an optional Modifier added to a spin or board target ("Add a twist") |
| **Board template** | challenges | Preset board setup: Weekly Board + Extra Credit (default), Photo Bingo, Blind Swap |
| **Plain board** | challenges | Board template with no preset rules: everyone shoots the same Target or each member gets their own; never a grid |
| **Weekly board** | challenges | Board template that runs seven days from creation and closes then; may carry one optional Extra credit twist |
| **Bingo board** | challenges | Board of the Photo Bingo template, target mode `grid`: its targets are a 3×3 or 5×5 card of distinct Prompts drawn on the server at creation. A member marks a cell by posting a Shot to it; a full row, column or diagonal is a line, and every cell marked is the full card |
| **Bingo card** | challenges | The grid of a Bingo board as a member sees it ("Your card"). On screen its parts are prompts; `cell` stays a code word (`board_cells`, `board_cell_id`). Marks are derived from the member's own Shot links, never stored, so one member's marks are never another's; "Line!" and "Full card" are derived too |
| **Blind Swap** | challenges | Board where each member spins the target for someone else. The creator starts the swap once members have joined (joining then closes) and the app pairs the members; who spun a target is never shown |
| **Extra credit** | challenges | Optional hard Twist on a weekly board, drawn once at creation from the `modifiers` deck and shown on the board header; display only: never required, never counted toward shots each, and no Shot is linked to it |
| **Guess the Technique** | challenges | A member guesses the technique of another member's tagged board shot, once; the tags and EXIF are hidden in the UI until the guess (not access control, DL-0047); the guess is visible to the guesser only |
| **Offline deck pack** | challenges | Decks and current board targets cached so Spin works without signal |
| **Reaction** | shots | One of a fixed set of learning prompts ("Great light", "Try a lower angle") on a shared shot; visible to the owner only (the reactor sees their own while the shot is on Everyone), never counted, never named |
| **Before/after pair** | shots | An older and a newer Shot of the same subject pinned side by side (`shot_pairs`); owner-only. The older Shot is "Before" |
| **Rhythm** | shots | "N of the last 4 weeks" indicator: rolling 7-day windows with at least one linked Shot; derived, never stored, and a quiet week never resets anything |
| **Self-critique** | shots | An optional one-line note ("What would I change?", up to 280 characters) on one of the learner's own Shots (`shot_notes`); owner-only, never shown to other viewers |
| **A year ago** | shots | An in-app card on My shots for the owner's Shots taken within 7 days of today's date a year ago; no notification of any kind |
| **Reshoot** | shots | Taking a new Shot of the same subject from an older one; the upload pairs the new Shot with the old one as a Before/after pair |
| **Golden hour** | challenges | The window when the sun is between -4 and +6 degrees altitude, shown on the Spin page's card for the learner's zone or exact location |
| **Blue hour** | challenges | The window when the sun is between -6 and -4 degrees altitude, shown beside Golden hour on the same card |
| **Home zone** | identity | Optional IANA timezone the user saved for golden-hour times (default is the browser's zone); never device GPS |

## Workflow terms

| Term | Meaning |
|---|---|
| **Design spec** | Per-subtask screen spec at `docs/design/specs/<subtask>.md`, written by `ui-designer` before tests: layout per breakpoint, every state, copy, accessibility, tokens, test hooks |
| **Micro-blueprint** | The smallest Task Blueprint: one subtask that mirrors an existing sibling. Every code change needs at least one ([template](../ai-methodology/task-blueprint-template.md#micro-blueprint)) |
| **Research brief** | Per-lesson fact sheet at `docs/research/lessons/<course-slug>/<lesson-slug>.md` (sourced facts with confidence, misconceptions, gear notes); the content author's only fact source |
| **Content pipeline** | research → write → independent content review → owner field test, used instead of the code pipeline for `content/` subtasks |
| **Verifier evidence** | The `verifier`'s table proving each acceptance criterion `met`, `not met` or `not evidenced`, with the command output, test name or screenshot behind it. Blueprint ticks come only from it |
