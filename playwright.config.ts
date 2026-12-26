import { defineConfig } from '@playwright/test'
import { TEST_BUILD_ID } from './tests/fixtures/build-stamp.mts'

// Specs import main-process modules that read the build-time __BUILD_ID__, which only the vite
// builds define. Workers load this config before any spec.
Object.assign(globalThis, { __BUILD_ID__: TEST_BUILD_ID })

export default defineConfig({
  testDir: 'e2e',
  projects: [
    // Under load the default 5s wait and 30s test limit are too short.
    {
      name: 'development',
      testIgnore: '**/packaged.spec.ts',
      timeout: 120_000,
      expect: { timeout: 15_000 }
    },
    { name: 'packaged', testMatch: '**/packaged.spec.ts' }
  ]
})
