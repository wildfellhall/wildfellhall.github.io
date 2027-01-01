import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createDecoder, generate, openCheckpoint } from '../quill-api/inference.js';
import { poetryPrefix, quillModels } from '../quill-api/models.js';

// Reference token IDs and pre-softmax scores from the original FP32 weights.
// Allow a small logit difference after quantization, but retain the top token.
const examples = {
  shakespeare: {
    prompt: 'JULIET:\nO gentle night,',
    ids: [43, 1859, 42, 1099, 27, 200, 48, 786, 825, 13],
    best: 295, score: 8.2797,
  },
  poetry: {
    prompt: poetryPrefix('The Evening Star', 'William Blake'),
    ids: [1, 204, 2, 919, 15004, 6699, 204, 3, 5175, 2933, 538, 204, 4, 204],
    best: 46, score: 12.1948,
  },
};

for (const [key, model] of Object.entries(quillModels)) {
  test(`the quill reproduces the first prediction of ${model.id}`, async () => {
    const bytes = await readFile(new URL('../quill-api/checkpoints/' + model.file, import.meta.url));
    const checkpoint = openCheckpoint(bytes.buffer, model);
    const { prompt, ids, best, score } = examples[key];
    assert.deepEqual(checkpoint.tokenizer.encode(prompt).ids, ids);
    const step = createDecoder(checkpoint, ids.length);
    for (const token of ids.slice(0, -1)) step(token, false);
    const logits = step(ids.at(-1));
    assert.equal(logits.indexOf(Math.max(...logits)), best);
    assert.ok(Math.abs(logits[best] - score) < 0.05);
    assert.throws(() => generate(checkpoint, 'test '.repeat(checkpoint.config.n_positions)).next(), /shorter/);
  });
}

test('the writing API accepts only the Pages origin and bounded writing requests', async t => {
  const { default: write } = await import('../quill-api/api/write.js');
  const { createServer } = await import('node:http');
  const server = createServer(write);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port + '/api/write';
  const origin = 'https://wildfellhall.github.io';
  const headers = { Origin: origin, 'Content-Type': 'application/json' };
  const preflight = await fetch(url, { method: 'OPTIONS', headers });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
  assert.match(preflight.headers.get('cache-control'), /no-store/);
  const foreign = await fetch(url, { method: 'OPTIONS', headers: { Origin: 'https://example.org' } });
  assert.equal(foreign.status, 403);
  assert.equal(foreign.headers.has('access-control-allow-origin'), false);
  assert.equal((await fetch(url, { headers })).status, 405);
  for (const body of ['{', '{"model":"unknown"}', '{"model":"poetry","prompt":"Moonlight"}',
    JSON.stringify({ model: 'shakespeare', prompt: 'a'.repeat(181) })]) {
    assert.equal((await fetch(url, { method: 'POST', headers, body })).status, 400);
  }
  assert.equal((await fetch(url, { method: 'POST', headers, body: 'x'.repeat(3073) })).status, 413);
});
