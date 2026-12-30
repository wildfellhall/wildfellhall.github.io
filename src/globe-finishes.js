import * as THREE from 'three';
import { frostCrystals } from './globe-frost.js';

// Tileable value noise. The rings, pores and lacquer relief all follow
// the same bent fibres, including around the seam of the turned foot.
export function noiseField(random) {
  const grid = Float32Array.from({ length: 65536 }, () => random() * 2 - 1);
  const at = (x, y) => grid[((y & 255) << 8) + (x & 255)];
  return function sample(u, v, nx, ny, offset = 0) {
    const x = u * nx, y = v * ny, x0 = Math.floor(x), y0 = Math.floor(y);
    const a = x - x0, b = y - y0, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
    const i = x0 % nx + offset, j = y0 % ny;
    const k = (x0 + 1) % nx + offset, l = (y0 + 1) % ny;
    return (1 - t) * ((1 - s) * at(i, j) + s * at(k, j)) + t * ((1 - s) * at(i, l) + s * at(k, l));
  };
}

function texture(canvas, color) {
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  if (color) map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Pack height, roughness and metalness in the same linear texture. Three
// reads the red, green and blue channels respectively for these maps.
function finish(width, height, sample) {
  const layers = [true, false].map(color => {
    const c = document.createElement('canvas');
    c.width = width; c.height = height;
    const ctx = c.getContext('2d');
    return { ctx, image: ctx.createImageData(width, height), map: texture(c, color) };
  });
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i += 4) {
    const pixel = sample(x / width, y / height);
    for (let j = 0; j < 2; j++) {
      const { data } = layers[j].image;
      data[i] = pixel[j * 3]; data[i + 1] = pixel[j * 3 + 1]; data[i + 2] = pixel[j * 3 + 2]; data[i + 3] = 255;
    }
  }
  for (const { ctx, image } of layers) ctx.putImageData(image, 0, 0);
  return { map: layers[0].map, bumpMap: layers[1].map, roughnessMap: layers[1].map, roughness: 1 };
}

let finishes;
export function antiqueFinishes(random) {
  if (finishes) return finishes;
  const n = noiseField(random);
  const wood = finish(640, 256, (x, y) => {
    const wave = n(x, y, 4, 3) * .041 + n(x, y, 9, 6) * .012 + n(x, y, 15, 14) * .003;
    const v = y + wave + 1;
    const figure = n(x, v, 4, 9) * .65 + n(x, v, 7, 17) * .35;
    const latewood = Math.pow(.5 + .5 * Math.sin(6.283 * (v * 19 + .41 * figure)), 7);
    const fibre = n(x, v, 13, 118) + .7 * n(x, v, 31, 191);
    const pore = Math.max(0, n(x, v, 58, 213) + .4 * fibre - .48);
    const polish = n(x, y, 7, 4, 78);
    const value = 32 * figure + 15 * fibre - latewood * 25 - pore * 57 + 8 * polish + 9 * random();
    return [110 + value, 61 + value * .7, 37 + value * .45, 153 + 23 * fibre - 92 * pore - latewood * 23,
      96 + 27 * polish + 65 * pore + 9 * fibre, 0];
  });
  const brass = finish(512, 256, (x, y) => {
    const scale = n(x, y, 7, 4) * .47 + n(x, y, 17, 10) * .33 + n(x, y, 40, 21) * .25 +
      n(x, y, 86, 43) * .19 + n(x, y, 162, 92) * .15 + .22 * (random() - .5);
    const tarnish = THREE.MathUtils.smoothstep(scale, -.23, .55);
    const oxide = THREE.MathUtils.smoothstep(scale, .42, .75);
    const pit = Math.max(0, random() ** 14 - .48 + .42 * scale);
    const lathe = 7 * n(x, y, 3, 218, 112) + (random() - .5) * 19;
    const value = .94 - .5 * tarnish - .32 * pit;
    return [198 * value - 14 * oxide + lathe, 154 * value + 14 * oxide + lathe, 93 * value + 23 * oxide + lathe,
      158 - 35 * tarnish - 119 * pit + lathe, 68 + 83 * tarnish + 86 * pit + lathe, 242 - 104 * tarnish - 66 * oxide];
  });
  brass.metalnessMap = brass.bumpMap;
  brass.metalness = 1;
  const frost = finish(128, 128, () => {
    const facet = random() ** 3;
    return [213 + 62 * facet, 224 + 46 * facet, 235 + 37 * facet, 42 + 183 * facet, 242 - 135 * facet, 0];
  });
  finishes = { wood, brass, frost };
  return finishes;
}

// Optical striae, water stains and fine abrasion are fixed to the glass.
// Keep their map separate from the fully mobile flakes in the liquid.
let glassMaps;
export function glassFinish(random) {
  if (glassMaps) return glassMaps;
  const n = noiseField(random);
  const { bumpMap: variation } = finish(256, 256, (x, y) => {
    const stain = n(x, y, 4, 3) * .55 + n(x, y, 11, 10) * .35 + n(x, y, 23, 22) * .28 +
      n(x, y, 56, 56) * .18 + n(x, y, 131, 125) * .13;
    const ripple = n(x, y, 5, 17, 30) + n(x, y, 8, 39, 21) * .26 + n(x, y, 17, 138, 43) * .08;
    return [0, 0, 0, 127 + 112 * stain, 127 + ripple * 97, 255 * random()];
  });
  const canvas = document.createElement('canvas');
  canvas.width = 2048; canvas.height = 768;
  const c = canvas.getContext('2d');
  c.fillStyle = '#000'; c.fillRect(0, 0, canvas.width, canvas.height);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 760; i++) {
    const r = .55 + 3.2 * random() ** 5;
    c.save(); c.translate(random() * 2048, random() * 768);
    c.scale(1 + random() * .42, .9 + random() * .24);
    c.strokeStyle = '#0000db'; c.lineWidth = .62 + r * .25;
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#ff0000'; c.beginPath(); c.arc(-r * .38, -r * .4, r * .45, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ef0000'; c.beginPath(); c.arc(0, 0, r * .74, .6, 1.86); c.stroke();
    c.restore();
  }
  for (let i = 0; i < 1350; i++) {
    c.save(); c.translate(random() * 2048, random() * 768); c.rotate(random() * 6.28);
    const len = 5 + 117 * random() ** 6;
    c.lineWidth = .35 + random() * .87;
    c.strokeStyle = 'rgba(0,255,0,' + (.12 + .72 * random()) + ')';
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * .43, len * .09, len, 0); c.stroke();
    c.restore();
  }
  glassMaps = { variation, seeds: texture(canvas, false), crystals: frostCrystals(random) };
  return glassMaps;
}
