import {defineConfig,devices} from '@playwright/test';

if(!process.env.CI||!process.env.DATA_FILE?.endsWith('defineai-browser-fixture.json')){
 throw new Error('Application browser checks require an isolated CI fixture; never use a live database.');
}

export default defineConfig({
 testDir:'./e2e',
 testMatch:'application-smoke.spec.ts',
 workers:1,
 fullyParallel:false,
 timeout:60000,
 expect:{timeout:15000},
 reporter:'list',
 use:{baseURL:'http://127.0.0.1:4173',headless:true,screenshot:'only-on-failure',trace:'off'},
 projects:[
  {name:'desktop',use:{...devices['Desktop Chrome'],viewport:{width:1440,height:900}}},
  {name:'mobile',use:{...devices['Pixel 7']}},
 ],
 webServer:[
  {command:'go run ./cmd/server',cwd:'../backend',url:'http://127.0.0.1:8080/api/health',reuseExistingServer:false,timeout:180000,stdout:'pipe',stderr:'pipe'},
  {command:'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',url:'http://127.0.0.1:4173',reuseExistingServer:false,timeout:60000},
 ],
});
