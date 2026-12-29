import { cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root=fileURLToPath(new URL('..',import.meta.url));
const target=resolve(root,'public/gesture/wasm');
mkdirSync(target,{recursive:true});
cpSync(resolve(root,'node_modules/@mediapipe/tasks-vision/wasm'),target,{recursive:true});
