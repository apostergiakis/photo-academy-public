import { Camera, Smartphone } from 'lucide-react'
import styles from './learn.module.css'

/** A device note sentence from the page model, with the matching device icon. */
export function DeviceNote({ text }: { text: string }) {
  const Icon = text.includes('written for a phone') ? Smartphone : Camera
  return (
    <p className={styles.note}>
      <Icon aria-hidden="true" size={16} strokeWidth={1.75} />
      {text}
    </p>
  )
}
