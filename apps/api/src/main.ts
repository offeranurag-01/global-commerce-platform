import { createApp } from './app.js';
export { createApp };

if (process.env.NODE_ENV !== 'test') {
  const app = await createApp();
  await app.listen(Number(process.env.API_PORT ?? 4000), '0.0.0.0');
  console.log(`[api] listening on ${process.env.API_PORT ?? 4000}`);
}
