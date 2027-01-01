import { readFile } from 'node:fs/promises';
import { setImmediate } from 'node:timers/promises';
import { generate, openCheckpoint } from '../inference.js';
import { poetryPrefix, quillModels } from '../models.js';

const site = 'https://wildfellhall.github.io';
const models = new Map();
const requests = new Map();
const maxBytes = 3072;
let running = 0;

function loadModel(model) {
  if (!models.has(model)) {
    // Only the weights and tokenizer are shared between invocations. The
    // decoder and all prompt-dependent state live for a single request.
    const bytes = readFile(new URL('../checkpoints/' + model.file, import.meta.url));
    models.set(model, bytes.then(data => openCheckpoint(data.buffer, model)).catch(error => {
      models.delete(model);
      throw error;
    }));
  }
  return models.get(model);
}

// Bound CPU work on a warm function instance. No prompt text is retained.
function withinLimit(ip) {
  const now = Date.now();
  for (const [key, entry] of requests) if (entry.until <= now) requests.delete(key);
  if (requests.size >= 2000 && !requests.has(ip)) return false;
  if (!requests.has(ip)) requests.set(ip, { count: 0, until: now + 60000 });
  return ++requests.get(ip).count <= 8;
}

async function readInput(req) {
  // Vercel may supply an already parsed body. Local Vite passes a Node stream.
  if (req.body !== undefined) return req.body;
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > maxBytes) return null;
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function parseInput(input) {
  if (!input || typeof input.prompt !== 'string' || input.prompt.length > 180) return;
  const { model, prompt, title, author } = input;
  if (model === 'shakespeare' && prompt.trim()) return { model: quillModels.shakespeare, prompt };
  if (model !== 'poetry' || typeof title !== 'string' || typeof author !== 'string') return;
  if (!title.trim() || !author.trim() || title.length > 80 || author.length > 60) return;
  return { model: quillModels.poetry, prompt: poetryPrefix(title, author) + prompt };
}

export default async function write(req, res) {
  const origin = req.headers.origin;
  const local = !process.env.VERCEL && /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);
  res.setHeader('Cache-Control', 'private, no-store, no-transform');
  res.setHeader('Vary', 'Origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  function reject(code) {
    res.statusCode = code;
    res.end();
  }
  if (origin !== site && !local) return reject(403);
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Max-Age', '600');
    return reject(204);
  }
  if (req.method !== 'POST') return reject(405);
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') return reject(415);
  if (Number(req.headers['content-length']) > maxBytes) return reject(413);

  let input;
  try {
    input = parseInput(await readInput(req));
  } catch {
    return reject(400);
  }
  if (!input) return reject(400);
  const ip = req.headers['x-vercel-forwarded-for'] || req.socket.remoteAddress;
  if (running >= 3 || !withinLimit(ip)) {
    res.setHeader('Retry-After', '60');
    return reject(429);
  }

  running++;
  try {
    const checkpoint = await loadModel(input.model);
    if (res.destroyed || req.signal?.aborted) return;
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    let last = 0, verse = '';
    for (const text of generate(checkpoint, input.prompt)) {
      if (res.destroyed || req.signal?.aborted) return;
      verse = text;
      // The byte tokenizer can revise its final character. Stream short
      // snapshots, yielding between tokens so a disconnect stops generation.
      if (Date.now() - last >= 85) {
        res.write(JSON.stringify({ text }) + '\n');
        last = Date.now();
      }
      await setImmediate();
    }
    if (!verse.trim()) throw new Error('No text');
    res.end(JSON.stringify({ text: verse, done: true }) + '\n');
  } catch (error) {
    if (res.destroyed) return;
    if (!res.headersSent) reject(error instanceof RangeError && error.message.includes('shorter') ? 422 : 503);
    else res.end();
  } finally {
    running--;
  }
}
