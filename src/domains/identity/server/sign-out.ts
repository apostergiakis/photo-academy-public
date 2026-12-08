import 'server-only'
import { createClient } from '@/lib/supabase/server'

/** Ends the session on this device only and clears its cookies. */
export async function signOut(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut({ scope: 'local' })
}
