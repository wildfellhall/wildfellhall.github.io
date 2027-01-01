// Prepare server-only checkpoints from the pinned Hugging Face revisions.
// An optional directory of <model ID>-<filename> files allows offline packing.

import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { quillModels } from './models.js';

const directory = new URL('./checkpoints/', import.meta.url);
await mkdir(directory, { recursive: true });
for (const model of Object.values(quillModels)) {
  const target = new URL(model.file, directory);
  if (!process.argv[2] && (await stat(target).catch(() => null))?.size === model.size) continue;
  async function source(file) {
    if (process.argv[2]) return readFile(join(process.argv[2], model.id + '-' + file));
    const response = await fetch(`https://huggingface.co/wildfellhall/${model.id}/resolve/${model.revision}/${file}`);
    if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  }
  const raw = await source('model.safetensors');
  const start = 8 + Number(raw.readBigUInt64LE());
  const tensors = JSON.parse(raw.toString('utf8', 8, start));
  const header = {
    id: model.id,
    revision: model.revision,
    config: JSON.parse(await source('config.json')),
    tokenizer: JSON.parse(await source('tokenizer.json')),
    tokenizerConfig: JSON.parse(await source('tokenizer_config.json')),
    weights: {},
  };
  const chunks = [];
  let offset = 0;
  function append(array) {
    const at = offset;
    chunks.push(Buffer.from(array.buffer, array.byteOffset, array.byteLength));
    offset += array.byteLength;
    return at;
  }
  // Store each linear projection by output row. Symmetric per-row int8
  // quantization keeps the two matrices sharing the vocabulary identical.
  for (const [key, tensor] of Object.entries(tensors)) {
    if (key === '__metadata__') continue;
    if (tensor.dtype !== 'F32') throw new Error('Expected FP32 ' + key);
    const name = key.replace(/^transformer\./, '');
    const [a, b] = tensor.shape;
    const values = new Float32Array(raw.buffer, raw.byteOffset + start + tensor.data_offsets[0], a * (b || 1));
    if (!b || name === 'wpe.weight') {
      header.weights[name] = { offset: append(values), length: values.length };
      continue;
    }
    const transpose = name !== 'wte.weight';
    const rows = transpose ? b : a,
      cols = transpose ? a : b;
    const scales = new Float32Array(rows),
      data = new Int8Array(values.length);
    for (let i = 0; i < rows; i++) {
      let largest = 0;
      const base = transpose ? i : i * cols,
        stride = transpose ? rows : 1;
      for (let j = 0; j < cols; j++) largest = Math.max(largest, Math.abs(values[base + j * stride]));
      scales[i] = (largest || 1) / 127;
      for (let j = 0; j < cols; j++) data[i * cols + j] = Math.round(values[base + j * stride] / scales[i]);
    }
    header.weights[name] = { rows, cols, scales: append(scales), offset: append(data) };
  }
  header.size = offset;
  const json = Buffer.from(JSON.stringify(header));
  const prefix = Buffer.alloc(4 + Math.ceil(json.length / 4) * 4);
  prefix.writeUInt32LE(json.length);
  json.copy(prefix, 4);
  if (prefix.length + offset !== model.size) throw new Error('Unexpected file size for ' + model.id);
  await writeFile(target, Buffer.concat([prefix, ...chunks]));
  console.log(model.id, prefix.length + offset);
}
