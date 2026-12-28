import { defineConfig } from 'vitest/config'

// Whole cities are built in the tests; on a busy machine that takes longer than the usual five seconds.
export default defineConfig({ define: { __SITE__: 'false' }, test: { testTimeout: 40_000 } })
