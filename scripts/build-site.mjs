import {cp, copyFile, readFile, writeFile} from 'node:fs/promises';

await cp('web', 'dist', {recursive:true});
await cp('hosted', 'dist/records', {recursive:true});
await copyFile('scripts/hosted-api.js','dist/hosted-api.js');
const core = await readFile('web/core.js','utf8');
const signature = 'export async function api(path, body) {';
if (!core.includes(signature)) throw Error('Missing workstation transport');
await writeFile('dist/core.js', core.replace(signature,
  'export {hostedApi as api} from "./hosted-api.js";\nimport {hostedApi as api} from "./hosted-api.js";\nasync function localApi(path, body) {'));
