import styles from '../loading.module.css'

export default function Loading() {
  return (
    <div aria-hidden="true">
      <div className={styles.bar} style={{ width: 120, height: 14 }} />
      <div className={styles.bar} style={{ width: 200, height: 36, marginTop: 16 }} />
      {Array.from({ length: 2 }, (_, i) => (
        <div key={i} className={styles.bar} style={{ height: 64, marginTop: 12, borderRadius: 10 }} />
      ))}
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className={styles.bar} style={{ height: 44, marginTop: 20, borderRadius: 10 }} />
      ))}
      <div className={styles.bar} style={{ height: 150, marginTop: 20, borderRadius: 14 }} />
    </div>
  )
}
