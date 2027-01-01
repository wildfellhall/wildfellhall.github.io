import { Tokenizer } from '@huggingface/tokenizers';

// These two checkpoints use the same GPT-2 blocks, tied embeddings and
// gelu_new. Only the large weight matrices are quantized. See the packer
// in prepare.mjs for the layout of the binary file.
export function openCheckpoint(buffer, model) {
  const length = new DataView(buffer).getUint32(0, true);
  const start = 4 + Math.ceil(length / 4) * 4;
  const data = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  if (data.id !== model.id || data.revision !== model.revision || buffer.byteLength !== start + data.size)
    throw new Error('Incomplete or incorrect checkpoint');
  const weights = {};
  for (const [name, entry] of Object.entries(data.weights)) {
    const { rows, cols, offset, scales } = entry;
    weights[name] = rows
      ? {
          rows,
          cols,
          scale: new Float32Array(buffer, start + scales, rows),
          values: new Int8Array(buffer, start + offset, rows * cols),
        }
      : new Float32Array(buffer, start + offset, entry.length);
  }
  // Keep padding and structural markers such as <|title|> out of the verse.
  // The end-of-text token must still be available to stop generation.
  const controlTokens = data.tokenizer.added_tokens
    .filter((token) => token.special && token.id !== data.config.eos_token_id)
    .map((token) => token.id);
  return { weights, config: data.config, controlTokens, tokenizer: new Tokenizer(data.tokenizer, data.tokenizerConfig) };
}

function project({ rows, cols, values, scale }, input, output, bias) {
  // Four independent sums keep this inner loop fast on the server.
  for (let i = 0, k = 0; i < rows; i++) {
    let a = 0,
      b = 0,
      c = 0,
      d = 0;
    for (let j = 0; j < cols; j += 4, k += 4) {
      a += input[j] * values[k];
      b += input[j + 1] * values[k + 1];
      c += input[j + 2] * values[k + 2];
      d += input[j + 3] * values[k + 3];
    }
    output[i] = (a + b + c + d) * scale[i] + (bias ? bias[i] : 0);
  }
}

// Each prompt has an independent key/value cache. Process only the new
// token at each step, with the full context available to every head.
export function createDecoder({ weights, config }, capacity) {
  const { n_embd: width, n_head: heads, n_layer: depth, layer_norm_epsilon: epsilon } = config;
  const size = width / heads;
  const vector = (length = width) => new Float32Array(length);
  const hidden = vector(),
    norm = vector(),
    qkv = vector(3 * width),
    mix = vector();
  const scores = vector(capacity),
    intermediate = vector(4 * width),
    delta = vector();
  const logits = vector(config.vocab_size);
  const vocab = weights['wte.weight'],
    positions = weights['wpe.weight'];
  const layers = Array.from({ length: depth }, () => ({
    keys: vector(capacity * width),
    values: vector(capacity * width),
  }));
  let position = 0;

  function normalize(name) {
    const scale = weights[name + '.weight'],
      bias = weights[name + '.bias'];
    let sum = 0,
      variance = 0;
    for (let i = 0; i < width; i++) sum += hidden[i];
    const mean = sum / width;
    for (let i = 0; i < width; i++) variance += (hidden[i] - mean) ** 2;
    const inverse = 1 / Math.sqrt(variance / width + epsilon);
    for (let i = 0; i < width; i++) norm[i] = (hidden[i] - mean) * inverse * scale[i] + bias[i];
  }
  function linear(name, input, output) {
    project(weights[name + '.weight'], input, output, weights[name + '.bias']);
  }
  function attend({ keys, values }) {
    keys.set(qkv.subarray(width, 2 * width), position * width);
    values.set(qkv.subarray(2 * width), position * width);
    mix.fill(0);
    for (let h = 0; h < width; h += size) {
      let max = -Infinity,
        sum = 0;
      for (let t = 0; t <= position; t++) {
        let dot = 0;
        for (let j = h; j < h + size; j++) dot += qkv[j] * keys[t * width + j];
        scores[t] = dot / Math.sqrt(size);
        max = Math.max(max, scores[t]);
      }
      for (let t = 0; t <= position; t++) sum += scores[t] = Math.exp(scores[t] - max);
      for (let t = 0; t <= position; t++) {
        const weight = scores[t] / sum;
        for (let j = h; j < h + size; j++) mix[j] += weight * values[t * width + j];
      }
    }
  }
  return function step(token, predict = true) {
    if (position >= capacity || position >= config.n_positions) throw new Error('Context exhausted');
    for (let i = 0; i < width; i++) {
      hidden[i] = vocab.values[token * width + i] * vocab.scale[token] + positions[position * width + i];
    }
    for (let layer = 0; layer < depth; layer++) {
      const name = 'h.' + layer + '.';
      normalize(name + 'ln_1');
      linear(name + 'attn.c_attn', norm, qkv);
      attend(layers[layer]);
      linear(name + 'attn.c_proj', mix, delta);
      for (let j = 0; j < width; j++) hidden[j] += delta[j];
      normalize(name + 'ln_2');
      linear(name + 'mlp.c_fc', norm, intermediate);
      for (let j = 0; j < intermediate.length; j++) {
        const x = intermediate[j];
        intermediate[j] = 0.5 * x * (1 + Math.tanh(0.7978845608 * (x + 0.044715 * x ** 3)));
      }
      linear(name + 'mlp.c_proj', intermediate, delta);
      for (let j = 0; j < width; j++) hidden[j] += delta[j];
    }
    position++;
    if (!predict) return;
    normalize('ln_f');
    project(vocab, norm, logits);
    return logits;
  };
}

function sample(logits, history, random) {
  const recent = new Set(history.slice(-48));
  for (const id of recent) logits[id] *= logits[id] > 0 ? 1 / 1.13 : 1.13;
  // Sample from the most likely words until 90% of the top-50 mass.
  const best = [];
  for (let id = 0; id < logits.length; id++) {
    if (best.length === 50 && logits[id] <= logits[best[49]]) continue;
    let j = best.length;
    while (j && logits[best[j - 1]] < logits[id]) j--;
    best.splice(j, 0, id);
    if (best.length > 50) best.pop();
  }
  const weights = best.map((id) => Math.exp((logits[id] - logits[best[0]]) / 0.78));
  const cutoff = 0.9 * weights.reduce((a, b) => a + b);
  let total = 0;
  for (const w of weights) {
    total += w;
    if (total >= cutoff) break;
  }
  let dart = random() * total;
  return best[weights.findIndex((w) => (dart -= w) <= 0)] ?? best[0];
}

export function* generate(checkpoint, prompt, random = Math.random) {
  const { tokenizer, config } = checkpoint;
  const input = tokenizer.encode(prompt).ids;
  const limit = Math.min(96, config.n_positions - input.length);
  if (!input.length || limit < 24) throw new RangeError('Please use a shorter opening.');
  const step = createDecoder(checkpoint, input.length + limit);
  for (const id of input.slice(0, -1)) step(id, false);
  const output = [];
  let token = input.at(-1);
  for (let i = 0; i < limit; i++) {
    const logits = step(token);
    for (const id of checkpoint.controlTokens) logits[id] = -Infinity;
    if (i < 4) logits[config.eos_token_id] = -Infinity;
    token = sample(logits, output, random);
    if (token === config.eos_token_id) break;
    output.push(token);
    const text = tokenizer.decode(output).replace(/\uFFFD+$/, '');
    yield text;
    if (i > 63 && /[.!?][’”"]?\s*$/u.test(text)) break;
  }
}
