import styles from './loading.module.css'

export default function Loading() {
  return (
    <div aria-hidden="true">
      <div className={styles.bar} style={{ width: 120, height: 12 }} />
      <div className={styles.bar} style={{ width: '60%', height: 36, marginTop: 16 }} />
      <div className={styles.bar} style={{ width: '100%', height: 14, marginTop: 24 }} />
      <div className={styles.bar} style={{ width: '90%', height: 14, marginTop: 12 }} />
      <div className={styles.bar} style={{ width: '70%', height: 14, marginTop: 12 }} />
    </div>
  )
}
