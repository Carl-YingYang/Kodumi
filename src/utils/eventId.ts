/**
 * Stable, device-generated event ids for cloud sync idempotency.
 *
 * An id is created exactly once per submitted attempt, persisted in the local
 * SQLite row, and reused on every retry - the cloud deduplicates on it. These
 * ids are not secrets, only deduplication keys, so a Math.random-based v4
 * generator (no native crypto dependency) is sufficient.
 */
export function makeEventId(): string {
  const hex = '0123456789abcdef';
  const rand = () => hex[Math.floor(Math.random() * 16)];
  // Version 4 variant shape: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
  return 'xxxxxxxx-4xxx-yxxx-xxxxxxxxxxxx'
    .replace(/x/g, rand)
    .replace('y', () => (Math.random() < 0.5 ? '8' : 'b'));
}
