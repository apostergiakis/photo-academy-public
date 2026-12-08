import { Camera, Smartphone } from 'lucide-react'
import { Markdown } from './Markdown'
import styles from './learn.module.css'

/** The "On your <gear>" tip box after a lesson body. */
export function GearTip({ tip }: { tip: { heading: string; title: string; body: string; device: 'camera' | 'phone' } }) {
  const Icon = tip.device === 'camera' ? Camera : Smartphone
  return (
    <aside aria-labelledby="tip-heading" className={styles.tip}>
      <div className={styles.tipHead}>
        <Icon aria-hidden="true" size={20} strokeWidth={1.75} />
        <h2 id="tip-heading">{tip.heading}</h2>
      </div>
      <h3>{tip.title}</h3>
      <div className={styles.tipBody}>
        <Markdown source={tip.body} />
      </div>
    </aside>
  )
}
