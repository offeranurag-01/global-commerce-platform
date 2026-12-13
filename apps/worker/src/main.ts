import { createPool } from '@gacp/db';
import { start } from './orchestrator.js';

const db = createPool();
const app = await start({ db, env: process.env });
const shutdown = async (sig: string) => {
  console.log(`[worker] ${sig}: draining`);
  await app.stop();
  await db.end();
  process.exit(0);
};
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
