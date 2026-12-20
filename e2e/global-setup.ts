import { startStorage } from './storage';

/** File storage runs for the whole test run, and stops with it */
export default async function globalSetup() {
  const server = await startStorage();
  return () => new Promise<void>((done) => void server.close(() => done()));
}
