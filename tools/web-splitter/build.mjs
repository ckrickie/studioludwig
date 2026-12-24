/**
 * Puts the two browser stem splitters and their runtime (onnxruntime-web, MIT) into public/vendor as plain files, so that the
 * site itself still needs no build step.
 *
 *   public/vendor/scnet     four tracks: src/scnet-worker.js, the model SCNet and the processor build of the runtime
 *   public/vendor/unblend   six tracks: npm package "unblend" and the graphics card build of the runtime
 *
 *   cd tools/web-splitter && npm install && npm run build
 */
import { build } from 'esbuild';
import { cp, mkdir, rm, stat, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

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
const mit = owner => `MIT License\n\n${owner}\n\n${terms}`;
const licences = (dir, list) => writeFile(`${dir}/LICENSES.txt`, `${list.map(([name, licence]) => `${name}\n\n${licence}`).join('\n\n\n--------------------------------------------------------------------------------\n\n')}\n`);
const FFT = 'fft.js, https://github.com/indutny/fft.js', ORT = 'onnxruntime-web, https://github.com/microsoft/onnxruntime\nParts by others inside it: https://github.com/microsoft/onnxruntime/blob/main/ThirdPartyNotices.txt';
await licences(out, [
  ['unblend, https://github.com/Ryan5453/unblend', text],
  [FFT, mit('Copyright Fedor Indutny, 2017.')],
  [ORT, mit('Copyright (c) Microsoft Corporation')],
]);

// ---- four tracks
const four = '../../public/vendor/scnet', MODEL = 'https://huggingface.co/audiojs/scnet/resolve/e71bcdb42bce1d62b7fae25ba90fcbcf90f73f46/scnet.int8.onnx';
await rm(four, { recursive: true, force: true });
await mkdir(`${four}/ort`, { recursive: true });
await build({ bundle: true, format: 'esm', target: 'es2022', minify: true, legalComments: 'none', entryPoints: ['src/scnet-worker.js'], outfile: `${four}/worker.js` });
// Browsers set aside all the memory a runtime may ever take, and iPhones refuse 4 GB. scnet-worker.js puts a smaller limit into ortPages.
const code = await readFile(`${four}/worker.js`, 'utf8'), LIMIT = 'maximum:65536,shared:!0';
if (code.split(LIMIT).length !== 2) throw new Error('The runtime asks for its memory in a new way.');
await writeFile(`${four}/worker.js`, code.replace(LIMIT, 'maximum:globalThis.ortPages||65536,shared:!0'));
for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) await cp(`${ort}/${f}`, `${four}/ort/${f}`);
const model = Buffer.from(await (await fetch(MODEL)).arrayBuffer());
if (createHash('sha256').update(model).digest('hex') !== '98228931494151762a1c4ab1ec7899a894b1f81fd4a509921a9d2f9bacc50845') throw new Error('This is not the model it should be.');
await writeFile(`${four}/scnet-e71bcdb.onnx`, model);
await licences(four, [
  ['SCNet, https://github.com/starrytong/SCNet: the trained model scnet-e71bcdb.onnx\nThe author confirmed that this licence covers the trained weights and copies in other formats: https://github.com/starrytong/SCNet/issues/35\nONNX version by audiojs: https://huggingface.co/audiojs/scnet', mit('Copyright (c) 2024 starrytong')],
  ['worker.js follows Music-Source-Separation-Training, https://github.com/ZFTurbo/Music-Source-Separation-Training', mit('Copyright (c) 2024 Roman Solovyev (ZFTurbo)')],
  ['worker.js follows @audio/neural-separate, https://github.com/audiojs/neural', mit('Copyright 2026 Dmitry Iv. and audiojs contributors')],
  [FFT, mit('Copyright Fedor Indutny, 2017.')],
  [ORT, mit('Copyright (c) Microsoft Corporation')],
]);
for (const f of [`${four}/ort/ort-wasm-simd-threaded.wasm`, `${four}/scnet-e71bcdb.onnx`]) if ((await stat(f)).size > 25 * 1024 * 1024) throw new Error(`${f} is larger than the 25 MiB Cloudflare takes.`);
const size = (await stat(`${out}/ort/ort-wasm-simd-threaded.asyncify.wasm`)).size;
if (size > 25 * 1024 * 1024) throw new Error(`The runtime has ${size} bytes, Cloudflare takes 25 MiB at most.`);
console.log('ok', size);
