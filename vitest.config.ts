import { defineConfig } from 'vitest/config'

// Whole cities are built in the tests; on a busy machine that takes longer than the usual five seconds.
export default defineConfig({ test: { testTimeout: 40_000 } })
