import styles from "./common-room.module.css";

/** `quiet`: a plain dark room for return visits, still announced to screen readers. */
export function RoomLoader({ stage = "Preparing your common room", quiet = false }: { stage?: string; quiet?: boolean }) {
  if (quiet) return <div className={styles.loader} role="status" aria-label={stage} />;
  return <div className={styles.loader} role="status" aria-live="polite"><span className={styles.loaderMark} aria-hidden="true">✧</span><span className={styles.eyebrow}>Beyond the ordinary</span><p>{stage}</p><span className={styles.loaderLine} aria-hidden="true" /></div>;
}
