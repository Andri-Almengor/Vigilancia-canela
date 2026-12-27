import {defineConfig} from '@playwright/test';
export default defineConfig({
 testDir:'tests/e2e',workers:1,retries:0,timeout:210000,
 use:{baseURL:'http://127.0.0.1:3140',browserName:'chromium',launchOptions:{args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']},trace:'retain-on-failure'},
 webServer:{command:'node server/index.js',url:'http://127.0.0.1:3140/health',timeout:60000,reuseExistingServer:false,env:{NODE_ENV:'development',PORT:'3140',APP_BASE_URL:'http://127.0.0.1:3140',DATABASE_URL:process.env.E2E_DATABASE_URL||'',SESSION_SECRET:'e'.repeat(64),SETUP_TOKEN:'t'.repeat(64),TURN_PROVIDER:'none',STUN_URLS:''}}
});
