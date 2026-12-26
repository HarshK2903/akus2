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
const port=Number(process.env.AKUS_TEST_PORT||41973),baseURL='http://127.0.0.1:'+port;
export default defineConfig({
 reporter:process.env.AKUS_TEST_DIR?[['list'],['./tests/native-acceptance-reporter.ts']]:undefined,
 testDir:'tests/workflows',outputDir:'test-results/workflows',workers:1,fullyParallel:false,retries:0,timeout:90000,
 use:{baseURL,actionTimeout:10000,navigationTimeout:15000,trace:'retain-on-failure',screenshot:'only-on-failure'},
 webServer:{command:process.env.AKUS_TEST_DIR?'node apps/api/dist/apps/api/src/server.js':'node apps/api/src/server.ts',url:baseURL+'/health/ready',reuseExistingServer:false,
  env:{APP_HOST:'127.0.0.1',APP_PORT:String(port),APP_BASE_URL:baseURL,DATABASE_URL:raw,
   GOOGLE_REDIRECT_URI:baseURL+'/auth/google/callback',EVIDENCE_STORAGE_PATH:storage,COOKIE_SECURE:'false'}}
});
