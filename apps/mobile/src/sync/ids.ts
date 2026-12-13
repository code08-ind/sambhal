import { getRandomBytes } from 'expo-crypto';
import { v7 } from 'uuid';

/** New row id, made on the phone: UUID v7, so ids sort by creation time (02_DB_DESIGN.md section 3) */
export function newId(): string {
  return v7({ random: getRandomBytes(16) });
}
