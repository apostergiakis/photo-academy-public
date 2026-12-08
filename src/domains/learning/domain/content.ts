import { z } from 'zod'

// Slugs are not part of any schema: they come from the file path, so frontmatter cannot forge one.
const text = z.string().min(1)

const courseSchema = z.object({
  title: text,
  order: z.number().int(),
  summary: text,
})

const https = z.url({ protocol: /^https$/ })
// gray-matter's YAML loader turns an unquoted 2026-10-17 into a Date.
const day = z.union([z.iso.date(), z.date().transform((d) => d.toISOString().slice(0, 10))])
const NEEDS_CREDIT = ['author', 'author_url', 'source_url', 'licence_url'] as const

const creditSchema = z
  .object({
    author: text.optional(),
    author_url: https.optional(),
    source_url: https.optional(),
    licence: z.enum(['unsplash', 'pexels', 'cc0', 'pdm', 'cc-by-4.0', 'original']),
    licence_url: https.optional(),
    modified: z.enum(['none', 'resized', 'cropped']),
    retrieved: day,
  })
  .superRefine((c, ctx) => {
    if (c.licence === 'original') return
    for (const key of NEEDS_CREDIT) {
      if (c[key] === undefined) ctx.addIssue({ code: 'custom', path: [key], message: `${key} is required unless the licence is original` })
    }
  })

const figureSchema = z.object({
  src: z.string().regex(/^\/lessons\/[a-z0-9-]+\/[a-z0-9-]+\.(webp|svg)$/),
  caption: text,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  // Needed only when a composition-grid embed shows the photo; the content check enforces that.
  alt: text.optional(),
  credit: creditSchema,
})

const lessonSchema = z.object({
  title: text,
  device: z.enum(['any', 'camera', 'phone']),
  order: z.number().int(),
  // Not ignored silently: a non-strict object would drop it, and the slug-forging tests need it non-strict.
  reading_minutes: z.never({ error: 'reading time is computed; remove reading_minutes' }).optional(),
  assignments: z.array(z.string()),
  figures: z.array(figureSchema).optional(),
})

const assignmentSchema = z.object({
  title: text,
  kind: z.enum(['drill', 'checkpoint', 'capstone']),
  covers: z.array(z.string()),
  device: z.enum(['any', 'camera', 'phone']),
  shots_required: z.number().int().min(1),
  objective: text,
  constraint: text,
  brief: text,
  hard_mode: z.string().optional(),
  self_check: z.array(text).length(3),
})

const gearTipSchema = z.object({ title: text })

export type CourseFrontmatter = z.infer<typeof courseSchema>
export type Figure = z.infer<typeof figureSchema>
export type LessonFrontmatter = z.infer<typeof lessonSchema>
export type AssignmentFrontmatter = z.infer<typeof assignmentSchema>
export type GearTipFrontmatter = z.infer<typeof gearTipSchema>

/** Validates course frontmatter; throws a ZodError when invalid. */
export function parseCourse(input: unknown): CourseFrontmatter {
  return courseSchema.parse(input)
}

/** Validates lesson frontmatter; throws a ZodError when invalid. */
export function parseLesson(input: unknown): LessonFrontmatter {
  return lessonSchema.parse(input)
}

/** Validates assignment frontmatter; throws a ZodError when invalid. */
export function parseAssignment(input: unknown): AssignmentFrontmatter {
  return assignmentSchema.parse(input)
}

/** Validates gear tip frontmatter; throws a ZodError when invalid. */
export function parseGearTip(input: unknown): GearTipFrontmatter {
  return gearTipSchema.parse(input)
}
