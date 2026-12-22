/** @jest-config-loader esbuild-register */

import type { Config } from 'jest';
import { createCjsPreset } from 'jest-preset-angular/presets/index.js';

// Pinned so date tests mean the same everywhere: in UTC (CI) a UTC/local mix-up is invisible.
process.env['TZ'] = 'Europe/Rome';

export default {
  ...createCjsPreset(),
  // Extends the preset's own pattern (which already exempts .mjs and @angular/common/locales)
  // rather than replacing it -- replacing it broke transforming Angular's own .mjs packages.
  transformIgnorePatterns: [
    String.raw`node_modules/(?!(.*\.mjs$|@angular/common/locales/.*\.js$|frappe-gantt/.*\.js$))`
  ],
  moduleNameMapper: {
    '\\.(css|scss)$': '<rootDir>/jest-style-mock.js'
  },
  setupFilesAfterEnv: ['<rootDir>/setup-jest.ts']
} satisfies Config;
