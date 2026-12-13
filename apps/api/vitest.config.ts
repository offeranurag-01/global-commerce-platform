import { defineConfig } from 'vitest/config';
// Tests import the tsc-built output in dist/ so Nest decorator metadata is exactly what production runs.
export default defineConfig({ test: { testTimeout: 60_000, hookTimeout: 60_000, fileParallelism: false } });
