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
const mit = async (name, dir) => `${name}\n\n${await readFile(`${dir}/LICENSE`, 'utf8').catch(() => 'MIT License, Copyright (c) Microsoft Corporation')}\n`;
await writeFile(`${out}/LICENSES.txt`, `${await mit('unblend', 'node_modules/unblend')}\n${await mit('onnxruntime-web', 'node_modules/onnxruntime-web')}`);
const size = (await stat(`${out}/ort/ort-wasm-simd-threaded.asyncify.wasm`)).size;
if (size > 25 * 1024 * 1024) throw new Error(`The runtime has ${size} bytes, Cloudflare takes 25 MiB at most.`);
console.log('ok', size);
