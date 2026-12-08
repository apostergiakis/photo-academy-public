import { join } from 'node:path'
// Direct imports, not the context barrels' UI: tsx cannot load CSS modules (run with --conditions=react-server).
import { loadBuiltinDecks } from '../src/domains/challenges/server/builtin-decks'
import { loadGearProfiles } from '../src/domains/identity/server/gear-profiles'
import { loadCatalog } from '../src/domains/learning/server/catalog'
import { loadReactionPrompts } from '../src/domains/shots/server/reaction-prompts'
import { checkFigureFiles } from './figure-files'

try {
  const profiles = await loadGearProfiles()
  const catalog = await loadCatalog()
  const reactions = await loadReactionPrompts()
  const decks = await loadBuiltinDecks(catalog.lessons)
  const fileProblems = await checkFigureFiles(catalog.lessons, join(process.cwd(), 'public'))
  if (fileProblems.length > 0) throw new Error(`figure files:\n${fileProblems.join('\n')}`)
  console.log(
    `content check: ${profiles.length} gear profiles, ${catalog.courses.length} courses, ` +
      `${catalog.lessons.length} lessons, ${catalog.assignments.length} assignments, ${catalog.tips.length} gear tips, ` +
      `${decks.length} decks, ${decks.reduce((n, d) => n + d.prompts.length, 0)} prompts, ${reactions.length} reaction prompts ok`,
  )
} catch (e) {
  console.error(`content check failed: ${e instanceof Error ? e.message : String(e)}`)
  process.exit(1)
}
