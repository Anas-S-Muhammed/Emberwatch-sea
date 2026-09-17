import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir: './tests', timeout: 45000,
  use: {baseURL: 'http://127.0.0.1:3000', viewport: {width: 1440, height: 1100},
    launchOptions: {args: ['--enable-unsafe-swiftshader']}, screenshot: 'only-on-failure'},
  webServer: [
    {command: 'python -m uvicorn emberwatch.main:app --host 127.0.0.1 --port 8000', cwd: '..',
      env: {PYTHONPATH: 'backend:.', DATA_MODE: 'demo', DATABASE_URL: ''}, url: 'http://127.0.0.1:8000/health', reuseExistingServer: !process.env.CI},
    {command: 'npm run start', url: 'http://127.0.0.1:3000', reuseExistingServer: !process.env.CI},
  ],
});
