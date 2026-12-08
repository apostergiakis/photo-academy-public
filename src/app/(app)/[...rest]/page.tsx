import { notFound } from 'next/navigation'

// Sends every unknown path to (app)/not-found.tsx so it renders inside the shell (the root not-found would not).
export default function Unknown() {
  notFound()
}
