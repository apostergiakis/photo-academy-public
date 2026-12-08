'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

type Props = { href: string; className?: string; activeClassName?: string; label?: string; children: React.ReactNode }

/** A link that is `aria-current="page"` when the pathname equals its href exactly (every shell route is one level). */
export function ActiveLink({ href, className, activeClassName, label, children }: Props) {
  const active = usePathname() === href
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={active ? [className, activeClassName].join(' ') : className}
    >
      {children}
    </Link>
  )
}
