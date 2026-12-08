import styles from '../loading.module.css'

export default function Loading() {
  return (
    <div aria-hidden="true">
      <div className={styles.bar} style={{ width: 120, height: 14 }} />
      <div className={styles.bar} style={{ width: '70%', height: 36, marginTop: 16 }} />
      <div className={styles.bar} style={{ width: 140, height: 13, marginTop: 8 }} />
      <div className={styles.bar} style={{ width: 140, height: 24, marginTop: 32 }} />
      <div className={styles.frames}>
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className={styles.bar} style={{ aspectRatio: '4 / 3' }} />
        ))}
      </div>
    </div>
  )
}
