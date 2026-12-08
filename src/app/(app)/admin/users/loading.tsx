import styles from './loading.module.css'

export default function Loading() {
  return (
    <div aria-hidden="true" style={{ maxWidth: 1040 }}>
      <div className={styles.bar} style={{ width: 160, height: 14 }} />
      <div className={styles.bar} style={{ width: 200, height: 32, marginTop: 12 }} />
      <div className={styles.bar} style={{ width: '100%', maxWidth: 420, height: 14, marginTop: 12 }} />
      <div className={styles.bar} style={{ width: 120, height: 24, marginTop: 32 }} />
      <div style={{ marginTop: 12 }}>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className={`${styles.bar} ${styles.row}`} />
        ))}
      </div>
      <div className={styles.bar} style={{ width: '100%', maxWidth: 400, height: 48, marginTop: 32 }} />
      <div className={styles.bar} style={{ width: '100%', maxWidth: 400, height: 48, marginTop: 20 }} />
    </div>
  )
}
