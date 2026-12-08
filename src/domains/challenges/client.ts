// Client-safe public entry (DL-0034, amended by DL-0051). The barrel in index.ts re-exports server modules, which a
// 'use client' file (an error boundary, say) must not import at runtime. Pure copy and labels from domain/, plus the
// browser-only offline spin queue and deck cache from client/. Not re-exported by index.ts, so server code never pulls
// IndexedDB modules in. Everything reached from here must stay free of server/, ui/, next/*, server-only and Supabase.
export { BOARD_COPY, boardMeta, memberLabel } from './domain/board-form-model'
export { enqueueSpin, idbSpinStore, nextDelay, pendingSpins, RATE_LIMIT_HOLD_MS, SPIN_QUEUE_EVENT, syncSpins } from './client/spin-queue'
export type { QueuedSpin, SpinQueueChange, SpinQueueStore, SyncResult } from './client/spin-queue'
export {
  cacheOwnDecks, clearDecks, clearOnSignOut, forgetOthers, forgetOwner, idbDeckStore, lastOwner, readOwnDecks, rememberOwner,
} from './client/deck-cache'
export type { DeckCacheStore } from './client/deck-cache'
export { DECK_COPY } from './domain/deck-editor-model'
