/**
 * Puts the browser stem splitter (npm package "unblend", MIT) and its runtime (onnxruntime-web, MIT) into
 * public/vendor/unblend as plain files, so that the site itself still needs no build step.
 *
 *   cd tools/web-splitter && npm install && npm run build
 */
import { build } from 'esbuild';
import { cp, mkdir, rm, stat, writeFile, readFile } from 'node:fs/promises';

const out = '../../public/vendor/unblend', pkg = 'node_modules/unblend/dist', ort = 'node_modules/onnxruntime-web/dist';
await rm(out, { recursive: true, force: true });
await mkdir(`${out}/ort`, { recursive: true });
const common = {
  bundle: true, format: 'esm', target: 'es2022', minify: true, legalComments: 'none',
  // the WebGPU build of the runtime: its .wasm stays below Cloudflare's limit of 25 MiB per file, the default one does not
  alias: { 'onnxruntime-web': 'onnxruntime-web/webgpu' },
};
await build({ ...common, entryPoints: [`${pkg}/index.js`], outfile: `${out}/index.js` });
await build({ ...common, entryPoints: ['onnx', 'stft', 'istft'].map(n => `${pkg}/workers/${n}-worker.js`), outdir: `${out}/workers` });
for (const f of ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm']) await cp(`${ort}/${f}`, `${out}/ort/${f}`);

// The licence texts have to travel with the code. unblend brings its own; the other two packages have none, so the same MIT text
// goes in under their names.
const text = (await readFile('node_modules/unblend/LICENSE', 'utf8')).trim(), terms = text.slice(text.indexOf('Permission is hereby granted'));
await writeFile(`${out}/LICENSES.txt`, `${[
  ['unblend, https://github.com/Ryan5453/unblend', text],
  ['fft.js, https://github.com/indutny/fft.js (inside unblend)', `MIT License\n\nCopyright Fedor Indutny, 2017.\n\n${terms}`],
  ['onnxruntime-web, https://github.com/microsoft/onnxruntime\nParts by others inside it: https://github.com/microsoft/onnxruntime/blob/main/ThirdPartyNotices.txt', `MIT License\n\nCopyright (c) Microsoft Corporation\n\n${terms}`],
].map(([name, licence]) => `${name}\n\n${licence}`).join('\n\n\n--------------------------------------------------------------------------------\n\n')}\n`);
const size = (await stat(`${out}/ort/ort-wasm-simd-threaded.asyncify.wasm`)).size;
if (size > 25 * 1024 * 1024) throw new Error(`The runtime has ${size} bytes, Cloudflare takes 25 MiB at most.`);
console.log('ok', size);
