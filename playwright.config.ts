import {defineConfig} from '@playwright/test';
export default defineConfig({
 reporter:process.env.AKUS_TEST_DIR?[['list'],['./tests/native-acceptance-reporter.ts']]:undefined,testDir:'tests/e2e',outputDir:'test-results/e2e',use:{baseURL:process.env.E2E_BASE_URL||'http://127.0.0.1:3000',trace:'retain-on-failure'},workers:1});
