import styles from './loading.module.css'

export default function Loading() {
  return (
    <div aria-hidden="true">
      <div className={styles.bar} style={{ width: 140, height: 36 }} />
      <div className={styles.bar} style={{ width: 80, height: 13, marginTop: 24 }} />
      <div className={styles.bar} style={{ height: 48, marginTop: 8 }} />
      <div className={styles.bar} style={{ height: 48, marginTop: 8 }} />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className={styles.bar} style={{ height: 64, marginTop: 12 }} />
      ))}
    </div>
  )
}
