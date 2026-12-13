import { createPool, migrate } from './index.js';
const pool = createPool();
migrate(pool)
  .then((a) => console.log(a.length ? `applied: ${a.join(', ')}` : 'no pending migrations'))
  .catch((e) => { console.error(e.message); process.exitCode = 1; })
  .finally(() => pool.end());
