import styles from './loading.module.css'

export default function Loading() {
  return (
    <div aria-hidden="true">
      <div className={styles.bar} style={{ width: 120, height: 14 }} />
      <div className={styles.bar} style={{ width: '100%', aspectRatio: '4 / 3', marginTop: 16, maxWidth: 720 }} />
      <div className={styles.bar} style={{ width: '60%', height: 14, marginTop: 20 }} />
      <div className={styles.bar} style={{ width: '40%', height: 14, marginTop: 12 }} />
      <div className={styles.bar} style={{ width: '80%', height: 14, marginTop: 12 }} />
    </div>
  )
}
