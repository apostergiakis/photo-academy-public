import styles from '../../loading.module.css'

export default function Loading() {
  return (
    <div aria-hidden="true">
      <div className={styles.bar} style={{ width: 120, height: 14 }} />
      <div className={styles.bar} style={{ width: 160, height: 36, marginTop: 16 }} />
      <div className={styles.bar} style={{ width: 80, height: 14, marginTop: 8 }} />
      {[0, 1, 2].map((i) => (
        <div key={i} className={styles.bar} style={{ width: '100%', maxWidth: 560, height: 64, marginTop: i === 0 ? 24 : 0 }} />
      ))}
    </div>
  )
}
