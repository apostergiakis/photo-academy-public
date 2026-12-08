import styles from './loading.module.css'

export default function Loading() {
  return (
    <div aria-hidden="true">
      <div className={styles.bar} style={{ width: 220, height: 36 }} />
      <div className={styles.bar} style={{ width: 280, maxWidth: '100%', height: 15, marginTop: 12 }} />
      <div className={styles.bar} style={{ height: 150, marginTop: 16, borderRadius: 14 }} />
      <div className={styles.bar} style={{ width: 240, maxWidth: '100%', height: 44, marginTop: 10, borderRadius: 999 }} />
      <div className={styles.bar} style={{ width: 160, height: 24, marginTop: 32 }} />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className={`${styles.bar} ${styles.row}`} />
      ))}
    </div>
  )
}
