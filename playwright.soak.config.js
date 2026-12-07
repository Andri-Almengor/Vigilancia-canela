import {defineConfig} from '@playwright/test';
const raw=process.env.SOAK_SECONDS||'90',seconds=Number(raw);
if(!/^\d+$/.test(raw)||!Number.isInteger(seconds)||seconds<60||seconds>86400)throw Error('SOAK_SECONDS debe estar entre 60 y 86400');
const url=new URL(process.env.SOAK_DATABASE_URL||'');
if(!['postgres:','postgresql:'].includes(url.protocol)||!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||!/^\/canela_soak(?:_[a-z0-9]+)?$/.test(url.pathname))throw Error('Solo una base PostgreSQL local y desechable canela_soak');
export default defineConfig({
 testDir:'tests/soak',workers:1,retries:0,timeout:(seconds+180)*1000,
 outputDir:'soak-results',reporter:'list',
 use:{baseURL:'http://127.0.0.1:3142',browserName:'chromium',launchOptions:{args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']},trace:'off',video:'off',screenshot:'off'}
});
