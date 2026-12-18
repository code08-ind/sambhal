import Storage from 'expo-sqlite/kv-store';
import { newId } from './ids';

/** This install's id, sent with every push of changes and kept with its notification token */
export function deviceId(): string {
  const saved = Storage.getItemSync('sambhal-device-id');
  if (saved) return saved;
  const id = newId();
  Storage.setItemSync('sambhal-device-id', id);
  return id;
}
