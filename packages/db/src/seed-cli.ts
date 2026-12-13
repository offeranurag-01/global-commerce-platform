import { createPool, seed } from './index.js';
const pool = createPool();
seed(pool)
  .then((c) => console.log('seeded', c))
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => pool.end());
