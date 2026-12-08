import { z } from 'zod'

// ADR 0006: a location key means the pick list leaked GPS; reject the payload loudly instead of silently stripping it.
const LOCATION_KEY = /^(gps|geo).*|^(lat|latitude|lng|lon|long|longitude|location|altitude)$/i

const whitelist = z.object({
  deviceType: z.enum(['camera', 'phone']),
  takenAt: z.iso.datetime().optional(),
  // Bounds equal the DB's numeric(5,2) and numeric(6,2): a value Zod accepts never overflows or rounds to 0 (> 0 CHECK).
  aperture: z.number().min(0.01).max(999.99).optional(),
  shutter: z.string().min(1).max(64).optional(),
  iso: z.number().int().positive().optional(),
  focalMm: z.number().min(0.01).max(9999.99).optional(),
  lens: z.string().min(1).max(200).optional(),
}) // z.object strips unknown keys by default

/** The EXIF whitelist that may reach the database (shots columns); unknown keys are stripped, location keys rejected. */
export const exifSchema = z
  .custom<Record<string, unknown>>((v) => typeof v === 'object' && v !== null && !Array.isArray(v))
  .refine((v) => !Object.keys(v).some((k) => LOCATION_KEY.test(k)), 'location data is never accepted')
  .pipe(whitelist)

export type Exif = z.infer<typeof exifSchema>
