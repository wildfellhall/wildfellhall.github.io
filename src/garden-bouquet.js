import * as THREE from 'three';
import { bead, mesh, randomSequence } from './globe-workshop.js';

const tau = 2 * Math.PI;
const up = new THREE.Vector3(0, 1, 0);
const vec = (x, y, z) => new THREE.Vector3(x, y, z);

// Each petal and blade is a curved, two-sided surface. Local colour runs
// from the shaded attachment to the paper-thin, light-catching margin.
function blade(parent, finish, cols, rows, point) {
  const g = new THREE.PlaneGeometry(1, 1, cols, rows);
  const { position, uv } = g.attributes;
  const colors = [];
  for (let i = 0; i < uv.count; i++) {
    const [x, y, z, tint] = point(uv.getX(i) * 2 - 1, uv.getY(i));
    position.setXYZ(i, x, y, z);
    colors.push(tint.r, tint.g, tint.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return mesh(parent, g, finish);
}

function stalk(parent, material, from, bend, to, radius) {
  const curve = new THREE.QuadraticBezierCurve3(from, bend, to);
  mesh(parent, new THREE.TubeGeometry(curve, 10, radius, 6), material);
  return curve;
}

function leaf(parent, m, start, end, roll) {
  const length = start.distanceTo(end);
  const mid = new THREE.Color('#a0a462'),
    green = new THREE.Color('#496239');
  const item = blade(parent, m.leaf, 8, 20, (s, t) => {
    const edge = Math.sin(t * Math.PI) ** 0.78;
    const serration = 1 - 0.073 * (Math.round(20 * t) % 2);
    const vein = Math.exp(-Math.abs(s) * 15);
    const rib = Math.cos(t * tau * 5 - Math.abs(s) * 4);
    const x = s * length * 0.263 * edge * serration;
    const z = length * (edge * (0.12 + 0.041 * Math.abs(s) + 0.009 * rib) - 0.155 * t ** 3 + 0.08 * s * t);
    const color = green.clone().lerp(mid, 0.17 + 0.27 * t + 0.41 * vein + 0.074 * rib);
    return [x, t * length, z, color.multiplyScalar(0.66 + 0.34 * t)];
  });
  item.position.copy(start);
  item.quaternion.setFromUnitVectors(up, end.clone().sub(start).normalize());
  item.rotateY(roll);
}

// Build the corolla from the outside in. Each succeeding whorl cups more
// steeply and winds farther round the centre of the flower.
function rose(parent, m, random, centre, axis, radius, palette, openness) {
  const head = new THREE.Group();
  head.position.copy(centre);
  head.scale.setScalar(radius);
  head.quaternion.setFromUnitVectors(up, axis.clone().normalize());
  parent.add(head);
  const [heart, shell, rim] = palette.map((c) => new THREE.Color(c));
  const phase = random() * tau;
  // A rolled centre and a continuous petal cup keep the green receptacle
  // concealed even when the flower is viewed straight down its axis.
  blade(head, m.petal, 24, 7, (s, t) => {
    const a = s * Math.PI;
    const r = 0.68 * t;
    return [r * Math.cos(a), -0.054 + 0.045 * t, r * Math.sin(a), heart.clone().lerp(shell, 0.35 + 0.42 * t)];
  });
  blade(head, m.petal, 36, 6, (s, t) => {
    const a = s * tau + phase + 0.58 * t;
    const r = (0.012 + 0.087 * (s + 1)) * (0.24 + 0.76 * t);
    return [r * Math.cos(a), -0.24 + t * (0.74 - 0.044 * s), r * Math.sin(a), heart.clone().lerp(shell, 0.74 * t * t)];
  });
  for (let layer = 0; layer < 6; layer++) {
    const count = [6, 7, 6, 5, 4, 3][layer];
    const curl = layer / 5;
    for (let k = 0; k < count; k++) {
      const angle = (tau * (k + 0.22 * random())) / count + 2.4 * layer + phase;
      const reach = (1 - 0.88 * curl) * (0.93 + 0.12 * random());
      const height = 0.208 + 0.15 * random() + 0.29 * curl - 0.055 * curl ** 3;
      const base = heart.clone().lerp(shell, 0.78 - 0.6 * curl + 0.09 * random());
      const blush = shell.clone().lerp(rim, 0.87 - 0.46 * curl);
      blade(head, m.petal, 10, 6, (s, t) => {
        const a = angle + (s * (0.72 + 1.04 * t) * Math.PI) / count + (0.39 + 0.96 * curl) * t;
        const fold = Math.sin(6 * s + angle) + 0.42 * Math.sin(14 * s + phase);
        const open = openness * (1 - 0.8 * curl);
        const lip = t ** 5;
        const r =
          reach *
          (0.19 +
            (0.92 - 0.24 * open) * Math.sin(t * 1.98) +
            (0.42 * open - 0.18) * lip -
            0.127 * s * s * t +
            0.124 * s * t +
            0.027 * fold * t * t);
        const h =
          -0.56 +
          t * (0.56 + height) +
          0.33 * (1 - open) * (1 - curl) * t -
          0.23 * open * lip -
          0.17 * s * s * t +
          0.054 * fold * lip +
          0.09 * s * t;
        const tint = base
          .clone()
          .lerp(blush, t ** 1.78)
          .multiplyScalar(0.51 + 0.55 * t + 0.05 * fold * t);
        return [r * Math.cos(a), h, r * Math.sin(a), tint];
      });
    }
  }
  bead(head, m.calyx, 0, -0.44, 0, 0.355, 0.256, 0.355);
  for (let j = 0; j < 5; j++) {
    const a = (j * tau) / 5;
    leaf(head, m, vec(0, -0.61, 0), vec(0.76 * Math.cos(a), -0.19, 0.76 * Math.sin(a)), a);
  }
}

function spray(parent, m, random, origin, tip, count, blue) {
  const branch = stalk(parent, m.stem, origin, vec(0.79 * tip.x, tip.y - 0.28, tip.z * 0.69), tip, 0.011);
  const tint = new THREE.Color(blue ? '#8f99d8' : '#ffdbcf');
  const edge = new THREE.Color(blue ? '#d2dbff' : '#fffbe5');
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + tip.x;
    const p = branch.getPoint(0.39 + (0.61 * i) / count);
    const flower = p.clone().add(vec(0.136 * Math.sin(a), 0.1 + random() * 0.115, 0.163 * Math.cos(a)));
    stalk(parent, m.stem, p, flower.clone().add(vec(0, -0.108, 0)), flower, 0.005);
    const head = new THREE.Group();
    head.position.copy(flower);
    head.quaternion.setFromUnitVectors(up, vec(0.72 * Math.sin(a), 0.5 + random(), 0.48 + Math.cos(a)).normalize());
    parent.add(head);
    const r = (0.066 + 0.031 * random()) * (blue ? 1.14 : 0.83);
    for (let j = 0; j < 5; j++) {
      const angle = (j * tau) / 5 + a;
      const petal = blade(head, m.petal, 4, 4, (s, t) => [
        r * s * 0.395 * Math.sin(t * Math.PI) ** 0.58,
        r * (0.35 * t + 0.14 * s * s * t),
        t * r,
        tint.clone().lerp(edge, t ** 1.5),
      ]);
      petal.rotation.y = angle;
    }
    bead(head, m.pollen, 0, 0.014, 0, 0.021, 0.017, 0.021);
  }
}

export function arrangeFlowers(parent) {
  const random = randomSequence(1847);
  const m = {
    petal: new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      sheen: 0.49,
      sheenColor: new THREE.Color('#ffe5d1'),
      sheenRoughness: 0.76,
      roughness: 0.81,
    }),
    leaf: new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.64 }),
    stem: new THREE.MeshStandardMaterial({ color: '#546235', roughness: 0.88 }),
    calyx: new THREE.MeshStandardMaterial({ color: '#596239' }),
    pollen: new THREE.MeshStandardMaterial({ color: '#efb343', roughness: 0.71 }),
  };
  // Approximate light scattered back through thin petals. The tint follows
  // each petal's pigmentation, including on the shaded side of the bloom.
  m.petal.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance += 0.235 * diffuseColor.rgb;',
    );
  };
  const rosewood = ['#991636', '#dd3d6c', '#ff9db2'];
  const blush = ['#ce3858', '#ff879a', '#ffded5'];
  const milk = ['#ff996e', '#ffe2b7', '#fffef3'];
  const lilac = ['#872851', '#c17b9b', '#ffcdd6'];
  const origin = vec(0, 1.34, 0);
  for (const [x, y, z, size, tilt, color, open] of [
    [-0.19, 2.64, 0.02, 0.528, [0.05, 1, 0.4], blush, 1],
    [0.47, 2.34, 0.38, 0.438, [0.47, 0.6, 0.84], rosewood, 0.98],
    [-0.6, 2.18, 0.415, 0.404, [-0.68, 0.78, 0.96], milk, 0.92],
    [0.569, 2.63, -0.374, 0.364, [0.59, 1, -0.34], milk, 0.83],
    [-0.695, 2.42, -0.46, 0.363, [-0.65, 0.85, -0.69], rosewood, 0.76],
    [-0.056, 2.16, -0.661, 0.405, [0.12, 0.43, -1], lilac, 0.94],
    [0.922, 2.067, -0.08, 0.286, [0.99, 0.49, -0.27], blush, 0.57],
    [-0.892, 2.68, -0.021, 0.236, [-0.52, 1, 0.2], lilac, 0.32],
    [0.034, 2.993, -0.473, 0.215, [0.26, 1, -0.31], rosewood, 0.29],
    [-0.043, 2.065, 0.714, 0.241, [-0.13, 0.57, 1], blush, 0.53],
  ]) {
    const centre = vec(x, y, z),
      axis = vec(...tilt).normalize();
    const joint = centre.clone().addScaledVector(axis, -0.44 * size);
    const stem = stalk(parent, m.stem, origin, vec(x * 0.28, 1.72, z * 0.38), joint, 0.019);
    const p = stem.getPoint(0.46);
    leaf(parent, m, p, vec(x * 1.32, y - 0.28, z * 1.43), random() * tau);
    rose(parent, m, random, centre, axis, size, color, open);
  }
  for (let i = 0; i < 13; i++) {
    const a = (i * tau) / 13 + 0.19;
    const d = 0.85 + random() * 0.31;
    const end = vec(Math.sin(a) * d, 1.67 + random() * 0.45, 0.88 * Math.cos(a) * d);
    const branch = stalk(parent, m.stem, origin, vec(0.28 * end.x, 1.91, 0.26 * end.z), end, 0.012);
    for (let j = 0; j < 3; j++) {
      const p = branch.getPoint(0.42 + j * 0.27),
        turn = a + [0.78, -0.63, 0][j];
      leaf(
        parent,
        m,
        p,
        p.clone().add(vec(0.44 * Math.sin(turn), 0.036 + random() * 0.25, 0.36 * Math.cos(turn))),
        a + 0.1 + random() * 0.51,
      );
    }
  }
  for (const [x, y, z, n, blue] of [
    [-1.13, 2.39, 0.238, 9, true],
    [0.07, 2.31, 0.864, 8, true],
    [0.92, 2.706, 0.086, 9, false],
    [0.33, 2.48, -0.89, 7, true],
    [-0.59, 2.87, -0.684, 7, false],
    [-0.41, 2.16, 0.841, 7, false],
    [1.114, 2.059, 0.404, 6, true],
    [-1.02, 2.063, -0.595, 7, false],
  ])
    spray(parent, m, random, origin, vec(x, y, z), n, blue);
}
