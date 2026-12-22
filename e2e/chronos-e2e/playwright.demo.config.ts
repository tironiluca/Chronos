import { defineConfig, devices } from '@playwright/test';

// The built GitHub Pages site (scripts/build-site.sh), served like GitHub Pages does. No API runs.
export default defineConfig({
  testDir: './demo',
  fullyParallel: true,
  retries: process.env['CI'] ? 1 : 0,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4300/Chronos/' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } }
  ],
  webServer: {
    command: 'node serve-site.mjs',
    url: 'http://localhost:4300/Chronos/',
    reuseExistingServer: !process.env['CI']
  }
});
