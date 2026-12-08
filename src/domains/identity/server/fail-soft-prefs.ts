import 'server-only'
import { unstable_rethrow } from 'next/navigation'

/** Awaits a prefs read and turns a failure into { status: 'error' } (the switches render disabled); Next control-flow errors still escape. */
export async function failSoftPrefs<T>(read: Promise<T>): Promise<T | { status: 'error' }> {
  try {
    return await read
  } catch (error) {
    unstable_rethrow(error)
    console.error('prefs read failed') // no message: it can carry row data
    return { status: 'error' }
  }
}
