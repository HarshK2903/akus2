import fs from 'node:fs';
import {checkpoint} from './checkpoint-state.mjs';
const saved=checkpoint(JSON.parse(fs.readFileSync(0,'utf8')));
console.log('Saved checkpoint',saved.id);
