import {defineConfig} from 'vite';
export default defineConfig({server:{host:'127.0.0.1',port:5173,proxy:{'/api':'http://localhost:3000','/auth/google':'http://localhost:3000','/health':'http://localhost:3000'}}});
