import styles from '../../shots/[id]/loading.module.css'

export default function Loading() {
  return (
    <div aria-hidden="true">
      <div className={styles.bar} style={{ width: 160, height: 14 }} />
      <div className={styles.bar} style={{ width: 200, height: 32, marginTop: 12 }} />
      <div className={styles.bar} style={{ width: '100%', maxWidth: 420, height: 14, marginTop: 12 }} />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} style={{ maxWidth: 880, marginTop: 24 }}>
          <div className={styles.bar} style={{ width: '100%', maxWidth: 320, aspectRatio: '4 / 3', borderRadius: 6 }} />
          <div className={styles.bar} style={{ width: 90, height: 16, marginTop: 12 }} />
          <div className={styles.bar} style={{ width: 160, height: 13, marginTop: 8 }} />
          <div className={styles.bar} style={{ width: 200, height: 14, marginTop: 8 }} />
        </div>
      ))}
    </div>
  )
}
