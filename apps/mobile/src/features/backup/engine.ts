// File backup (03_API_DESIGN.md section 5): after each sync, bills on this phone go up and newer
// bills from other phones come down, straight to and from the storage with signed addresses. Off, and
// not mentioned anywhere, until the server has storage.
import { getNetworkStateAsync, type NetworkStateType } from 'expo-network';
import { eq } from 'drizzle-orm';
import { useSession } from '@/auth/session';
import { dataChanged, dataChangedSoon } from '@/data/changes';
import { db } from '@/db/client';
import { documents } from '@/db/schema';
import {
  dropFile,
  fetchFile,
  keepFile,
  putFile,
  readBytes,
  sha256,
  writeCache,
} from '@/features/capture/native';
import { openFile as openPrivateFile, sealFile } from '@/features/private/crypto';
import { accountKey } from '@/features/private/key';
import { callFunction } from '@/lib/functions';
import i18n from '@/lib/i18n';
import { report } from '@/lib/monitoring';
import { toast } from '@/ui/Toast';
import {
  type FileRow,
  GIVE_UP_AFTER,
  holdsBack,
  keptName,
  listFiles,
  markFile,
  toDownload,
  toLock,
  toUpload,
} from './model';
import { type BackupStatus, useBackup } from './store';

/** Downloads asked for at once: their addresses work for 10 minutes */
const DOWNLOAD_BATCH = 10;
const FULL_AGAIN_MS = 7 * 86_400_000;

/** Nothing more can be done now: offline, or someone else signed in */
class Stop extends Error {}

const account = () => useSession.getState().session?.user.id ?? null;

const MOBILE: readonly string[] = [
  'CELLULAR',
  'WIMAX',
  'BLUETOOTH',
] satisfies `${NetworkStateType}`[];
export const onMobileData = (type: NetworkStateType | undefined) =>
  type !== undefined && MOBILE.includes(type);

const setProgress = (id: string, part: number | null) =>
  useBackup.setState((s) => {
    const { [id]: _was, ...progress } = s.progress;
    return { progress: part === null ? progress : { ...progress, [id]: part } };
  });

/** The server's answer. Throws Stop when there is none, or the account changed meanwhile. */
async function ask<T>(who: string | null, path: string, method: 'GET' | 'POST', body?: unknown) {
  const res = await callFunction(path, method, body);
  if (!res || account() !== who || [401, 429].includes(res.status) || res.status >= 500)
    throw new Stop();
  return { status: res.status, body: (await res.json().catch(() => null)) as T | null };
}

async function loadStatus(who: string | null): Promise<BackupStatus> {
  const { body } = await ask<BackupStatus>(who, 'files-upload-url', 'GET');
  if (!body) throw new Stop();
  useBackup.getState().set({ status: body });
  return body;
}

type UploadAnswer =
  | { outcome: 'ok'; upload_url: string; headers: Record<string, string> }
  | { outcome: 'storage_full'; mine: boolean }
  | { outcome: 'uploaded' }
  | { outcome: 'wait' };

/** True when the backup has it now; 'full' when there is no room for it */
async function upload(who: string | null, f: FileRow): Promise<boolean | 'full'> {
  const { id } = f.doc;
  const done = () => {
    // The server's own word for it arrives with the next pull
    db.update(documents).set({ upload_state: 'uploaded' }).where(eq(documents.id, id)).run();
    markFile(db, f, { state: 'uploaded', attempts: 0 });
    return true;
  };
  const failed = () => {
    const attempts = Math.min(f.attempts, GIVE_UP_AFTER) + 1;
    markFile(db, f, { state: 'failed', attempts });
    return false;
  };

  const { status, body } = await ask<UploadAnswer>(who, 'files-upload-url', 'POST', {
    document_id: id,
  });
  if (status !== 200 || !body) return failed();
  // As the bill is now: it may have become private, or stopped being so, while the server was asked
  const now = listFiles(db).find((x) => x.doc.id === id);
  if (!now?.localUri || holdsBack(now) || now.doc.sealed !== f.doc.sealed) return false;
  if (body.outcome === 'uploaded') return done();
  if (body.outcome === 'wait') return false;
  if (body.outcome === 'storage_full') {
    useBackup.setState({ full: { mine: body.mine } });
    return 'full';
  }
  setProgress(id, 0);
  try {
    // An extra-private bill goes up encrypted: the server has the encrypted file's size and fingerprint
    let from = f.localUri!;
    if (f.doc.sealed) {
      const key = accountKey();
      if (!key) return false;
      from = writeCache(`${id}.sealed`, sealFile(key, await readBytes(from)));
    }
    const sent = await putFile(body.upload_url, body.headers, from, (part) =>
      setProgress(id, part),
    );
    if (account() !== who || sent === null) throw new Stop();
    if (sent < 200 || sent >= 300) return failed();
    const there = await ask<{ uploaded: boolean }>(who, 'files-complete', 'POST', {
      document_id: id,
    });
    return there.body?.uploaded ? done() : failed();
  } finally {
    setProgress(id, null);
  }
}

/**
 * Not in the storage although the server says so, or an extra-private bill whose file this phone can't
 * open: not asked for again until the app restarts
 */
const missing = new Set<string>();

/** Downloads these bills, checks them and keeps them. Returns how many arrived. */
async function download(who: string | null, files: readonly FileRow[]): Promise<number> {
  const { status, body } = await ask<{
    files: { document_id: string; url: string; sha256: string }[];
  }>(who, 'files-download-url', 'POST', { document_ids: files.map((f) => f.doc.id) });
  if (status !== 200 || !body) return 0;
  let arrived = 0;
  for (const { document_id: id, url, sha256: sum } of body.files) {
    const f = files.find((x) => x.doc.id === id);
    if (!f) continue;
    setProgress(id, 0);
    try {
      const got = await fetchFile(url, keptName(f.doc), (part) => setProgress(id, part));
      if (account() !== who || got === 'offline') throw new Stop();
      if (got === 'gone') {
        missing.add(id); // the others can still come
        continue;
      }
      let { uri } = got;
      if ((await sha256(uri)) !== sum.trim()) continue; // cut short: next time
      if (f.doc.sealed) {
        // Extra private: opened here, with the readable file's fingerprint from the sealed row
        const key = accountKey();
        const plain = key ? openPrivateFile(key, await readBytes(uri), f.doc.sha256) : null;
        if (!key) continue;
        if (!plain) {
          missing.add(id);
          report(new Error('a private bill did not open'), 'file backup');
          toast({ message: i18n.t('private.billWontOpen'), problem: true });
          continue;
        }
        uri = writeCache(`${id}.open`, plain);
      }
      if (account() !== who) throw new Stop();
      markFile(db, f, { localUri: keepFile(uri, keptName(f.doc)), state: 'uploaded', attempts: 0 });
      if (f.doc.sealed) dropFile(uri);
      arrived++;
      dataChangedSoon();
    } finally {
      setProgress(id, null);
    }
  }
  return arrived;
}

const STATUS_MS = 15 * 60_000;
let checked: { who: string; at: number } | null = null;
let running: Promise<void> | null = null;

async function run(byHand: boolean): Promise<void> {
  const who = account();
  if (!who) return;
  const store = useBackup.getState();
  const files = listFiles(db);
  const urgent = () => {
    const { fetch, send } = toLock(listFiles(db));
    return accountKey() ? { fetch: fetch.filter((f) => !missing.has(f.doc.id)), send } : null;
  };
  const busy =
    (urgent()?.fetch.length ?? 0) +
    toUpload(files, new Date(), byHand).length +
    toDownload(files, store.keepAll).filter((f) => !missing.has(f.doc.id)).length;
  // Syncs run every minute: with nothing to do, asking now and then is enough
  if (!busy && !byHand && checked?.who === who && Date.now() - checked.at < STATUS_MS) return;
  const status = await loadStatus(who);
  checked = { who, at: Date.now() };
  if (!status.available) return;

  const downloads = toDownload(listFiles(db), store.keepAll).filter((f) => !missing.has(f.doc.id));
  if (store.welcomedFor !== who) {
    store.set({ welcomedFor: who });
    if (downloads.length) useBackup.setState({ restoring: true });
  }
  // Bills to be locked don't wait for Wi-Fi: until then the backup has a readable copy of them
  const locks = urgent();
  if (locks?.fetch.length) await download(who, locks.fetch);
  for (const f of toUpload(locks?.send ?? [], new Date(), byHand)) await upload(who, f);
  if (locks?.fetch.length || locks?.send.length) dataChanged();

  // "Back up now" is a choice to use whatever connection there is
  if (store.wifiOnly && !byHand && onMobileData((await getNetworkStateAsync()).type)) return;

  let went = 0;
  /** By vault (each has its owner's storage): no room for files of this size or more */
  const tooBig = new Map<string, number>();
  const notSent: string[] = [];
  for (const f of toUpload(listFiles(db), new Date(), byHand)) {
    const { vault_id: vault, bytes } = f.doc;
    if (bytes >= (tooBig.get(vault) ?? Infinity)) continue;
    const result = await upload(who, f);
    if (result === 'full') tooBig.set(vault, bytes);
    else if (result) went++;
    else if (!f.attempts && listFiles(db).find((x) => x.doc.id === f.doc.id)?.local === 'failed')
      notSent.push(f.doc.id);
    dataChangedSoon();
  }
  if (notSent.length) useBackup.setState({ notSent });
  if (!tooBig.size) useBackup.setState({ full: null });
  const { full, fullShownAt } = useBackup.getState();
  if (full?.mine && Date.now() - new Date(fullShownAt ?? 0).getTime() > FULL_AGAIN_MS) {
    store.set({ fullShownAt: new Date().toISOString() });
    useBackup.setState({ fullSheet: true });
  }
  for (let i = 0; i < downloads.length; i += DOWNLOAD_BATCH)
    await download(who, downloads.slice(i, i + DOWNLOAD_BATCH));
  if (went) await loadStatus(who);
}

/** Backs up and brings back what is waiting. One at a time; a call meanwhile waits for the running one. */
export function runBackup(byHand = false): Promise<void> {
  if (running) return byHand ? running.then(() => runBackup(true)) : running;
  useBackup.setState({ running: true });
  running = run(byHand)
    .catch((e: unknown) => {
      if (!(e instanceof Stop)) throw e;
    })
    .finally(() => {
      running = null;
      useBackup.setState({ running: false });
    });
  return running;
}

/** These bills again, after "Couldn't back up" */
export async function retryUpload(...ids: string[]): Promise<void> {
  const files = listFiles(db).filter((x) => ids.includes(x.doc.id));
  if (!files.length) return;
  for (const f of files) markFile(db, f, { state: 'pending', attempts: 0 });
  dataChanged();
  await runBackup(false);
}

/** Sends these bills now, over any connection: somebody is waiting for them to be read */
export async function sendNow(ids: readonly string[]): Promise<void> {
  if (!ids.length || !useBackup.getState().status?.available) return;
  const who = account();
  try {
    for (const f of listFiles(db)) {
      if (!ids.includes(f.doc.id) || !f.localUri || f.doc.server_seq === 0) continue;
      if (f.doc.upload_state !== 'uploaded') await upload(who, f);
    }
  } catch (e) {
    if (!(e instanceof Stop)) throw e; // offline: the question itself will say so
  }
  dataChanged();
}

/** Brings bills here that are only on the backup, over any connection. True when all are here. */
export async function bringHere(ids: readonly string[]): Promise<boolean> {
  if (!useBackup.getState().status?.available) return false;
  const wanted = listFiles(db).filter(
    (f) => ids.includes(f.doc.id) && !f.localUri && f.doc.upload_state === 'uploaded',
  );
  if (!wanted.length) return true;
  try {
    return (await download(account(), wanted)) === wanted.length;
  } catch {
    return false; // offline
  }
}
