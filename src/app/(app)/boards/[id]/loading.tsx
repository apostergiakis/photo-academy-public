import styles from '../loading.module.css'

export default function Loading() {
  return (
    <div aria-hidden="true">
      <div className={styles.bar} style={{ width: 120, height: 14 }} />
      <div className={styles.bar} style={{ width: '60%', height: 36, marginTop: 16 }} />
      <div className={styles.bar} style={{ width: 220, height: 13, marginTop: 8 }} />
      <div className={styles.bar} style={{ width: 200, height: 44, marginTop: 12 }} />
      <div className={styles.bar} style={{ width: '70%', height: 48, marginTop: 24 }} />
      {[0, 1].map((i) => (
        <div key={i} className={styles.bar} style={{ width: '100%', maxWidth: 560, height: i === 0 ? 200 : 44, marginTop: 10 }} />
      ))}
      <div className={styles.bar} style={{ width: 160, height: 28, marginTop: 32 }} />
      <div className={styles.bar} style={{ width: 220, height: 44, marginTop: 12 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 12 }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={styles.bar} style={{ aspectRatio: '4 / 3' }} />
        ))}
      </div>
    </div>
  )
}
