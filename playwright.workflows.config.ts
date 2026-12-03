import {defineConfig} from '@playwright/test';
import path from 'node:path';

const raw=process.env.TEST_DATABASE_URL,storage=process.env.AKUS_E2E_EVIDENCE_DIR;
if(!raw||!storage||!path.isAbsolute(storage))throw Error('Supply TEST_DATABASE_URL and an absolute private AKUS_E2E_EVIDENCE_DIR for the isolated acceptance service.');
const testDb=new URL(raw);
if(!/^\/akus_test(?:_[a-z0-9_]+)?$/.test(testDb.pathname))throw Error('Mutation tests require a dedicated akus_test database.');
if(process.env.DATABASE_URL){
 const live=new URL(process.env.DATABASE_URL);
 if(live.hostname===testDb.hostname&&(live.port||'5432')===(testDb.port||'5432')&&live.pathname===testDb.pathname)throw Error('An operational database cannot be used for this suite.');
}
const port=41973,baseURL='http://127.0.0.1:'+port;
export default defineConfig({
 testDir:'tests/workflows',workers:1,fullyParallel:false,retries:0,timeout:90000,
 use:{baseURL,trace:'off',screenshot:'off'},
 webServer:{command:'node apps/api/src/server.ts',url:baseURL+'/health/ready',reuseExistingServer:false,
  env:{APP_HOST:'127.0.0.1',APP_PORT:String(port),APP_BASE_URL:baseURL,DATABASE_URL:raw,
   GOOGLE_REDIRECT_URI:baseURL+'/auth/google/callback',EVIDENCE_STORAGE_PATH:storage,COOKIE_SECURE:'false'}}
});
