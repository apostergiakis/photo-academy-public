import styles from './[id]/loading.module.css'

export default function Loading() {
  return (
    <div aria-hidden="true">
      <div className={styles.bar} style={{ width: 160, height: 32 }} />
      <div className={styles.bar} style={{ width: 80, height: 14, marginTop: 8 }} />
      <div className={styles.bar} style={{ width: 160, height: 14, marginTop: 16 }} />
      <div className={styles.bar} style={{ width: '100%', maxWidth: 220, height: 44, marginTop: 16 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 8, marginTop: 20 }}>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className={styles.bar} style={{ aspectRatio: '4 / 3', borderRadius: 6 }} />
        ))}
      </div>
    </div>
  )
}
