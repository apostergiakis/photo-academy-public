import styles from '../../loading.module.css'

export default function Loading() {
  return (
    <div aria-hidden="true">
      <div className={styles.bar} style={{ width: '70%', height: 36 }} />
      <div className={styles.bar} style={{ width: 280, maxWidth: '100%', height: 16, marginTop: 16 }} />
      <div className={styles.bar} style={{ width: 160, height: 44, marginTop: 24 }} />
    </div>
  )
}
