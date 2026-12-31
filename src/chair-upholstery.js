import * as THREE from 'three';
import { noiseField } from './globe-finishes.js';
import { mesh, paintedTexture, turn, wire } from './globe-workshop.js';
import { smoothPeriodicNormals } from './furniture-profiles.js';

const tau = Math.PI * 2;
const { smoothstep, lerp } = THREE.MathUtils;

// Half-drop repeat with a palmette above each flower and a pair of
// scrolling branches joining it to the next row of the trellis.
function roseDamask(c) {
  function petal(x, y, w, h, angle) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-w, -h * 0.24, -w * 0.74, -h * 0.66, 0, -h);
    c.bezierCurveTo(w * 0.74, -h * 0.66, w, -h * 0.24, 0, 0);
    c.fill();
    c.stroke();
    c.restore();
  }
  c.lineWidth = 1.7;
  c.fillStyle = '#fff0d980';
  c.strokeStyle = '#965a6078';
  for (let row = -1; row <= 3; row++)
    for (let col = -1; col <= 3; col++) {
      c.save();
      c.translate(192 * col + (row % 2) * 96, 192 * row);
      for (const sign of [-1, 1]) {
        c.save();
        c.scale(sign, 1);
        c.beginPath();
        c.moveTo(0, 68);
        c.bezierCurveTo(11, 25, 98, 49, 75, -18);
        c.bezierCurveTo(61, -58, 24, -29, 43, -12);
        c.bezierCurveTo(57, 0, 66, -18, 54, -20);
        c.stroke();
        c.beginPath();
        c.moveTo(0, 70);
        c.bezierCurveTo(32, 33, 83, 66, 96, 116);
        c.stroke();
        for (let i = 0; i < 4; i++) {
          petal(8 + 13 * i, 51 - 6 * i, 8, 24 - i, 0.04 - i * 0.192);
          petal(12 + 14 * i, 60 - 6 * i + 2 * i * i, 8, 23, 2.41 - i * 0.155);
          petal(7 + 10 * i, -25 - 4 * i, 9, 41 - 4 * i, 0.267 + 0.235 * i);
        }
        petal(53, 14, 8, 21, 1.08);
        petal(80, 15, 7, 28, 0.46);
        c.restore();
      }
      petal(0, -23, 12, 58, 0);
      for (let i = 0; i < 13; i++) {
        c.rotate(2.4);
        c.beginPath();
        c.ellipse(18 - i * 1.35, 0, 13 - i * 0.69, 16 - i * 0.87, 0.5, 0, tau);
        c.fill();
        c.stroke();
      }
      c.restore();
    }
}

// One repeat spans the same length on the loose cushion, arms and back.
// The short pile leans in small patches, with finer strands running along
// the nap. Pack height, roughness and sheen roughness into R, G and A.
const repeat = 1.85;
function velvet() {
  const size = 512;
  const relief = new Uint8ClampedArray(size * size * 4);
  const cloth = paintedTexture(size, size, (c, random) => {
    const noise = noiseField(random);
    const pixels = c.createImageData(size, size);
    for (let y = 0, i = 0; y < size; y++)
      for (let x = 0; x < size; x++, i += 4) {
        const u = x / size,
          v = y / size;
        const bend = noise(u, v, 5, 7) * 0.026 + noise(u, v, 18, 12, 32) * 0.004;
        const along = 1 + u + bend;
        const nap =
          0.52 * noise(along, v, 8, 6, 48) + 0.35 * noise(along, v, 27, 19, 73) + 0.24 * noise(along, v, 65, 44, 109);
        const strands = noise(along, v, 211, 77, 89) + 0.62 * noise(along, v, 122, 49, 216);
        const fleck = random() - 0.5;
        const light = 15 * nap + 11 * strands + 29 * fleck;
        pixels.data[i] = 232 + 0.8 * light;
        pixels.data[i + 1] = 185 + light;
        pixels.data[i + 2] = 190 + light;
        pixels.data[i + 3] = 255;
        relief[i] = 128 + 43 * strands + 109 * fleck + 17 * nap;
        relief[i + 1] = 201 - 36 * nap - 16 * strands;
        relief[i + 3] = 161 - 58 * nap + 21 * strands;
      }
    c.putImageData(pixels, 0, 0);
  });
  const pile = new THREE.DataTexture(new Uint8Array(relief.buffer), size, size);
  pile.flipY = true;
  pile.generateMipmaps = true;
  pile.minFilter = THREE.LinearMipmapLinearFilter;
  pile.magFilter = THREE.LinearFilter;
  pile.anisotropy = 4;
  pile.needsUpdate = true;
  for (const map of [cloth, pile]) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshPhysicalMaterial({
    map: cloth,
    bumpMap: pile,
    bumpScale: 0.38,
    roughnessMap: pile,
    roughness: 1,
    sheen: 0.91,
    sheenColor: new THREE.Color('#ffdfd9'),
    sheenRoughnessMap: pile,
    sheenRoughness: 0.93,
  });
}

export function upholstery() {
  const fabric = velvet();
  const tuft = fabric.clone();
  tuft.vertexColors = true;
  tuft.name = 'diamond-tufted-rose-velvet';
  const piping = fabric.clone();
  piping.color.set('#edcecb');
  const damask = fabric.clone();
  damask.name = 'rose-damask-chair-back';
  damask.map = paintedTexture(512, 512, (c) => {
    c.drawImage(fabric.map.image, 0, 0);
    c.scale(512 / 384, 512 / 384);
    roseDamask(c);
  });
  damask.map.wrapS = damask.map.wrapT = THREE.RepeatWrapping;
  return { fabric, tuft, damask, piping };
}

// Sweep a row of points around each piece. The duplicate texture seam gets
// a shared normal so there is no hard line where the fabric wraps around.
export function surface(columns, rows, point, reverse = false) {
  const geometry = new THREE.PlaneGeometry(1, 1, columns, rows);
  const { position, uv } = geometry.attributes;
  const shade = [];
  for (let i = 0; i < position.count; i++) {
    const u = reverse ? 1 - uv.getX(i) : uv.getX(i);
    const [x, y, z, s, t, value] = point(u, uv.getY(i));
    position.setXYZ(i, x, y, z);
    uv.setXY(i, s, t);
    if (value !== undefined) shade.push(value, value, value);
  }
  if (shade.length) geometry.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  geometry.computeVertexNormals();
  smoothPeriodicNormals(geometry, rows + 1, columns + 1);
  return geometry;
}

export function loop(shape, steps) {
  // Sample the outline once, then share its local frame between the timber,
  // the braid and the tightly fitted edge of the padding.
  const points = shape.getSpacedPoints(steps);
  return points.map((p, i) => {
    const d = points[(i + 1) % steps]
      .clone()
      .sub(points[(i + steps - 1) % steps])
      .normalize();
    return { x: p.x, y: p.y, nx: -d.y, ny: d.x };
  });
}

const dx = 1.01,
  dy = 1.29,
  centreY = 5.73;
function quilting(x, y) {
  // Two families of diagonal folds meet at each button. Sink the button
  // deeper than the folds, with a little gathered cloth on either side.
  const a = x / dx,
    b = (y - centreY) / dy;
  const s = a + b,
    t = a - b;
  const ds = s - Math.round(s),
    dt = t - Math.round(t);
  const r2 = ds * ds + dt * dt;
  const gather = Math.exp(-12 * r2);
  const pit = Math.exp(-27 * r2);
  const diamond = Math.sin(Math.PI * s) * Math.sin(Math.PI * t);
  // A rounded valley keeps the seam smooth through the bias of the cloth.
  const puff = ((0.024 + diamond * diamond) ** 0.248 - 0.396) / 0.61;
  const pleat = Math.exp(-ds * ds * 145) + Math.exp(-dt * dt * 145);
  const wrinkle = Math.sin(8 * Math.atan2(dt, ds) + r2 * 16) * gather;
  return {
    loft: 0.136 * puff - 0.147 * pit - 0.009 * pleat + 0.014 * wrinkle,
    shade: 0.89 + 0.11 * puff - 0.35 * gather - 0.053 * pleat,
  };
}

// Cloth is drawn over a shallow domed button and tucked under the lip.
// Map the nap across the face so it has the same scale as the padding.
function button(parent, material, x, y, z, tilt = 0) {
  const covered = turn(
    parent,
    material,
    [
      [0, -0.048],
      [0.067, -0.048],
      [0.087, -0.029],
      [0.09, -0.009],
      [0.087, 0.013],
      [0.076, 0.032],
      [0.051, 0.045],
      [0.026, 0.051],
      [0, 0.053],
    ],
    x,
    y,
    z,
    24,
  );
  const { position, uv } = covered.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, (x + position.getX(i)) / repeat, (y - position.getZ(i)) / repeat);
  }
  covered.rotation.set(Math.PI / 2, tilt, 0, 'YXZ');
}

export function paddedBack(parent, m, outline, backZ) {
  const steps = outline.length - 1;
  for (const front of [true, false]) {
    const geometry = surface(
      steps,
      front ? 96 : 16,
      (u, v) => {
        const edge = outline[Math.round(u * steps)];
        v = v ** 0.86;
        const x = v * edge.x,
          y = lerp(centreY, edge.y, v);
        const roll = Math.sqrt(Math.max(0, 1 - v ** 8));
        const base = backZ(x, y);
        if (!front) return [x, y, base - 0.103 - 0.16 * roll, x / repeat, y / repeat];
        const { loft, shade } = quilting(x, y);
        // Draw the padding in at the two junctions with the arm bolsters.
        const tuck = smoothstep(Math.abs(x), 1.31, 1.78) * (1 - smoothstep(y, 6.39, 7.06));
        return [
          x,
          y,
          base + 0.12 + roll * (0.252 + loft) * (1 - 0.78 * tuck),
          x / repeat,
          y / repeat,
          lerp(0.81, shade, roll),
        ];
      },
      !front,
    );
    mesh(parent, geometry, front ? m.tuft : m.damask);
  }
  for (let row = -3; row <= 3; row++) {
    for (let col = -2; col <= 2; col++) {
      if ((row + col) % 2) continue;
      const x = (dx * col) / 2,
        y = centreY + (dy * row) / 2;
      button(parent, m.piping, x, y, backZ(x, y) + 0.241, -0.16 * x);
    }
  }
}

// The top and boxing are sewn separately. Keep the grain aligned on
// the seat and run it lengthways on the narrow band between the welts.
export function cushion(parent, m) {
  const outline = new THREE.Shape();
  outline.moveTo(0, 1.81);
  outline.lineTo(1.4, 1.81);
  outline.absarc(1.4, 1.495, 0.315, Math.PI / 2, 0, true);
  outline.lineTo(1.715, -1.495);
  outline.absarc(1.4, -1.495, 0.315, 0, -Math.PI / 2, true);
  outline.lineTo(-1.4, -1.81);
  outline.absarc(-1.4, -1.495, 0.315, -Math.PI / 2, -Math.PI, true);
  outline.lineTo(-1.715, 1.495);
  outline.absarc(-1.4, 1.495, 0.315, Math.PI, Math.PI / 2, true);
  outline.closePath();
  const steps = 180,
    edge = loop(outline, steps);
  function seam(u, v) {
    const { x, y, nx, ny } = edge[Math.round(u * steps)];
    const swell = 0.048 * Math.sin(v * Math.PI);
    const z = -y - ny * swell;
    return [x + nx * swell, lerp(3.478, 3.046, v) + 0.032 * z, z + 0.202];
  }
  mesh(
    parent,
    surface(steps, 10, (u, v) => [...seam(u, v), 7.33 * u, 0.24 * v]),
    m.fabric,
  );
  for (const bottom of [false, true]) {
    const panel = surface(
      steps,
      bottom ? 10 : 40,
      (u, v) => {
        const [px, py, pz] = seam(u, bottom ? 1 : 0);
        const x = px * v,
          z = (pz - 0.202) * v;
        const crown = Math.sqrt(Math.max(0, 1 - v ** 13));
        const hollow = Math.exp(-((x / 0.93) ** 2 + ((z + 0.35) / 1.07) ** 2));
        const t = u * tau;
        const pulls = Math.sin(29 * t + 2.3 * Math.sin(7 * t) + 9 * v) + 0.55 * Math.sin(53 * t - v * 11);
        const wrinkle = 0.014 * pulls * Math.exp(-(((v - 0.924) / 0.06) ** 2));
        const loft = bottom ? -0.19 : 0.266 - 0.091 * hollow + wrinkle;
        const y = py + 0.032 * (z - pz + 0.202) + crown * loft;
        return [x, y, z + 0.202, x / repeat, z / repeat];
      },
      bottom,
    );
    mesh(parent, panel, m.fabric);
    const welt = edge.slice(0, -1).map((_, i) => seam(i / steps, bottom ? 1 : 0));
    wire(parent, m.piping, welt, 0.026, true);
  }
}

// In section each arm turns outwards over a narrower upholstered panel.
// Follow the same roll from the face of the arm up into the shoulder.
export function rolledArm(parent, m, side) {
  const section = new THREE.Shape();
  section.moveTo(1.9, 2.924);
  section.bezierCurveTo(1.35, 2.92, 1.64, 3.91, 1.542, 4.72);
  section.bezierCurveTo(1.41, 5.78, 2.93, 5.798, 2.753, 4.873);
  section.bezierCurveTo(2.7, 4.582, 2.415, 4.423, 2.184, 4.49);
  section.bezierCurveTo(2.106, 4.18, 2.368, 2.916, 1.9, 2.924);
  const steps = 128;
  const edge = loop(section, steps);
  function shape(x, y, v) {
    const rise = (1 - v) ** 3 * 0.842 - 0.116 * Math.sin(Math.PI * v) + 0.054 * v;
    const spread = smoothstep(y, 3.04, 5.23);
    const px = x - 0.148 * spread * (1 - v) + 0.036 * Math.sin(v * Math.PI);
    const gathers = Math.sin(32 * y + 7 * v) * Math.exp(-((v - 0.03) ** 2) * 61) * 0.007;
    // Stop against the reclining back rail without covering its outer bead.
    const heelZ = -1.26 - 0.127 * (y + spread * rise - 3) + 0.19 * (x - 1.95);
    return [side * (px + gathers), y + spread * rise, lerp(heelZ, 1.764 + 0.102 * spread, v)];
  }
  const panel = surface(
    steps,
    38,
    (u, v) => {
      const { x, y } = edge[Math.round(u * steps)];
      return [...shape(x, y, v), u * 4, v * 1.84];
    },
    side > 0,
  );
  mesh(parent, panel, m.fabric);
  const heel = surface(
    steps,
    8,
    (u, v) => {
      const p = edge[Math.round(u * steps)];
      const [x, y, z] = shape(lerp(1.96, p.x, v), lerp(4.79, p.y, v), 0);
      return [x, y, z - 0.084 * (1 - v ** 3), x / repeat, y / repeat];
    },
    side > 0,
  );
  mesh(parent, heel, m.fabric);

  // Roll the front edge over itself. A spiral valley models the fold
  // where the fabric disappears into the next turn of the scroll.
  const face = surface(
    steps,
    44,
    (u, v) => {
      const p = edge[Math.round(u * steps)];
      const a = (p.x - 2.137) * v,
        b = (p.y - 4.987) * v;
      const [x, y, z] = shape(2.137 + a, 4.987 + b, 1);
      const r = Math.hypot(a, b);
      const angle = (4.79 - Math.atan2(b, a) + tau) % tau;
      const turn = (r - 0.49 + 0.054 * angle) / (0.054 * tau);
      const distance = Math.abs(turn - Math.round(turn)) * 0.054 * tau;
      const fade = smoothstep(r, 0.04, 0.13) * (1 - smoothstep(r, 0.428, 0.546));
      const groove = Math.exp(-((distance / 0.041) ** 2)) * fade;
      const rim = Math.sqrt(Math.max(0, 1 - v ** 5));
      const puff = (0.161 - 0.019 * Math.max(0, 1 - distance / 0.15) * fade - 0.073 * groove) * rim;
      // Add the arc length of the rolled edge to the cloth coordinates.
      const extra = 0.115 * (1 - rim);
      return [x, y, z + puff, (x + side * extra * a) / repeat, (y + extra * b) / repeat, 0.98 - 0.31 * groove * rim];
    },
    side < 0,
  );
  mesh(parent, face, m.tuft);
  wire(
    parent,
    m.piping,
    edge.slice(0, -1).map((p) => shape(p.x, p.y, 1)),
    0.026,
    true,
  );
  button(parent, m.piping, side * 2.137, 5.04, 2.003);
  // The closing seam sits in the shadow beneath the returned roll.
  wire(
    parent,
    m.piping,
    Array.from({ length: 22 }, (_, i) => shape(2.186, 4.498, i / 21)),
    0.031,
  );
}
