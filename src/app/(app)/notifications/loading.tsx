import styles from './loading.module.css'

export default function Loading() {
  return (
    <div aria-hidden="true">
      <div className={`${styles.bar} ${styles.title}`} />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className={`${styles.bar} ${styles.row}`} />
      ))}
    </div>
  )
}
