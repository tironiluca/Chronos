import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: process.env['CI'] ? 2 : 0,
  // In CI the job's log has to say what failed; the HTML report is an artifact there.
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'html',
  use: {
    baseURL: 'http://localhost:4200',
    trace: 'on-first-retry'
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } }
  ],
  // Both halves of the app; whichever is already running locally is reused. An API started from
  // here gets its own SQLite file, so test data stays out of your chronos.db.
  webServer: [
    {
      command: 'dotnet run --project ../../src/Chronos.Api',
      url: 'http://localhost:5080/api/health',
      env: { DatabaseProvider: 'Sqlite', ConnectionStrings__Sqlite: 'Data Source=chronos-e2e.db' },
      timeout: 120_000,
      reuseExistingServer: !process.env['CI']
    },
    {
      command: 'npm start --prefix ../../frontend/chronos-web',
      url: 'http://localhost:4200',
      timeout: 120_000,
      reuseExistingServer: !process.env['CI']
    }
  ]
});
