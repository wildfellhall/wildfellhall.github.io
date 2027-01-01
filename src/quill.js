import * as THREE from 'three';
import { smoothPeriodicNormals } from './furniture-profiles.js';
import { batch, bead, group, mesh, randomSequence, turn, wire } from './globe-workshop.js';

const tau = 2 * Math.PI;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const axis = new THREE.CatmullRomCurve3([
  vec(-0.077, 0.39, 0.023),
  vec(0.117, 0.699, -0.043),
  vec(0.55, 1.37, -0.21),
  vec(1.16, 2.17, -0.46),
  vec(1.845, 2.865, -0.73),
  vec(2.61, 3.39, -0.905),
]);

function inkwell(root, brass, gilt) {
  const porcelain = new THREE.MeshPhysicalMaterial({
    color: '#fffdf6',
    roughness: 0.24,
    clearcoat: 1,
    clearcoatRoughness: 0.14,
  });
  const ink = new THREE.MeshPhysicalMaterial({ color: '#100b1c', roughness: 0.1, clearcoat: 1 });
  function band(r, y, w, metal = gilt, parent = root) {
    mesh(parent, new THREE.TorusGeometry(r, w, 8, 56), metal, 0, y).rotation.x = Math.PI / 2;
  }
  // Stepped gilt foot, glazed white porcelain and a dark meniscus inside the collar.
  turn(
    root,
    brass,
    [
      [0, 0],
      [0.44, 0],
      [0.493, 0.025],
      [0.502, 0.065],
      [0.475, 0.088],
      [0.429, 0.105],
      [0.408, 0.136],
      [0, 0.136],
    ],
    0,
    0,
    0,
    64,
  );
  band(0.49, 0.041, 0.013);
  band(0.426, 0.112, 0.014);
  const segments = 128;
  const body = turn(
    root,
    porcelain,
    [
      [0.37, 0.101],
      [0.425, 0.148],
      [0.458, 0.219],
      [0.451, 0.391],
      [0.423, 0.465],
      [0.337, 0.526],
      [0.251, 0.553],
      [0.239, 0.624],
      [0.186, 0.631],
      [0.18, 0.51],
      [0.3, 0.43],
      [0, 0.4],
    ],
    0,
    0,
    0,
    segments,
  );
  // Sixteen shallow, moulded flutes catch the light between the gilt ribs.
  const p = body.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    const depth = THREE.MathUtils.smoothstep(Math.hypot(x, z), 0.3, 0.44);
    const flute = 1 - 0.026 * depth * Math.sin(8 * Math.atan2(x, z)) ** 2;
    p.setXYZ(i, flute * x, p.getY(i), flute * z);
  }
  body.geometry.computeVertexNormals();
  const rows = p.count / (segments + 1);
  smoothPeriodicNormals(body.geometry, rows, segments + 1, rows, 1);
  turn(
    root,
    brass,
    [
      [0.212, 0.53],
      [0.287, 0.54],
      [0.299, 0.575],
      [0.276, 0.606],
      [0.27, 0.65],
      [0.305, 0.665],
      [0.309, 0.695],
      [0.29, 0.709],
      [0.196, 0.709],
      [0.185, 0.683],
      [0.184, 0.56],
    ],
    0,
    0,
    0,
    56,
  );
  band(0.302, 0.688, 0.012);
  band(0.212, 0.709, 0.008);
  band(0.288, 0.568, 0.013);
  turn(
    root,
    ink,
    [
      [0.188, 0.622],
      [0.175, 0.608],
      [0, 0.609],
    ],
    0,
    0,
    0,
    48,
  );
  for (let i = 0; i < 48; i++) {
    const a = (tau * i) / 48;
    bead(root, gilt, 0.468 * Math.sin(a), 0.087, 0.468 * Math.cos(a), 0.014);
    bead(root, gilt, 0.273 * Math.sin(a), 0.63, 0.273 * Math.cos(a), 0.009, 0.028, 0.009);
  }
  for (let i = 0; i < 8; i++) {
    const filigree = group(root, 0, 0, 0, (i * tau) / 8);
    wire(
      filigree,
      brass,
      [
        [0, 0.097, 0.408],
        [0, 0.24, 0.46],
        [0, 0.423, 0.45],
        [0, 0.5, 0.39],
        [0, 0.55, 0.269],
      ],
      0.009,
    );
    for (const side of [-1, 1]) {
      wire(
        filigree,
        gilt,
        [
          [0, 0.16, 0.44],
          [0.065 * side, 0.207, 0.452],
          [0.081 * side, 0.27, 0.449],
          [0.048 * side, 0.297, 0.454],
          [0.027 * side, 0.278, 0.458],
          [0.041 * side, 0.254, 0.457],
        ],
        0.006,
      );
    }
    bead(filigree, gilt, 0, 0.421, 0.445, 0.024, 0.038, 0.013);
  }
  const hinge = group(root, 0.277, 0.676, 0);
  mesh(hinge, new THREE.CylinderGeometry(0.044, 0.044, 0.21, 16), brass).rotation.x = Math.PI / 2;
  const lid = group(hinge, 0, 0, 0);
  lid.rotation.z = -0.78;
  const cap = group(lid, 0.296, 0, 0);
  turn(
    cap,
    brass,
    [
      [0, -0.018],
      [0.285, -0.018],
      [0.3, 0],
      [0.298, 0.035],
      [0.275, 0.058],
      [0.245, 0.061],
      [0.206, 0.079],
      [0, 0.103],
    ],
    0,
    0,
    0,
    48,
  );
  band(0.28, 0.05, 0.013, gilt, cap);
  band(0.186, 0.086, 0.008, gilt, cap);
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    bead(cap, gilt, 0.128 * Math.sin(a), 0.096, 0.128 * Math.cos(a), 0.02, 0.012, 0.055).rotation.y = a;
  }
  bead(cap, porcelain, 0, 0.114, 0, 0.074, 0.044, 0.074);
}

// Frame the feather along the spine, turning the vanes as the rachis bends.
const face = vec(0.04, 0.84, 0.76).normalize();
function frame(t) {
  const tangent = axis.getTangentAt(t);
  const across = face
    .clone()
    .cross(tangent)
    .normalize()
    .applyAxisAngle(tangent, 0.44 * t - 0.23);
  return { centre: axis.getPointAt(t), tangent, across, normal: tangent.clone().cross(across) };
}

function surface(root, material, draw) {
  const positions = [],
    colors = [],
    indices = [];
  function vertex(point, color, stride, join) {
    const i = positions.length / 3;
    positions.push(point.x, point.y, point.z);
    colors.push(color.r, color.g, color.b);
    if (join) indices.push(i - stride - 1, i - 1, i - stride, i - 1, i, i - stride);
  }
  draw(vertex);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  mesh(root, geometry, material);
}

function cutQuill(root) {
  const horn = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.42,
    clearcoat: 0.18,
  });
  const ivory = new THREE.Color('#fff3d7'),
    straw = new THREE.Color('#c39961');
  const wet = new THREE.Color('#261e2a');
  // The hollow barrel has a long oblique cut and a split for the ink.
  // Above the stripped grip it flattens into a tapering, grooved ridge.
  surface(root, horn, (vertex) => {
    const sides = 24,
      rings = 128;
    for (let i = 0; i <= rings; i++) {
      const t = i / rings;
      const { centre, across, normal } = frame(t);
      const bevel = THREE.MathUtils.smoothstep(t, -0.008, 0.114);
      const split = 0.04 * (1 - THREE.MathUtils.smoothstep(t, 0.062, 0.084));
      const radius = 0.0022 + 0.049 * (1 - t) ** 1.36;
      // Two vertices on the centre line let the nib open into two tines.
      for (let j = 0; j <= sides + 1; j++) {
        const left = j <= sides / 2;
        const angle = ((2 * (left ? j : j - 1)) / sides - 1) * Math.PI * (0.034 + 0.966 * bevel);
        const a = angle + (left ? -split : split);
        const groove = 1 - 0.28 * Math.max(0, -Math.cos(a)) ** 28;
        const point = centre
          .clone()
          .addScaledVector(across, radius * Math.sin(a))
          .addScaledVector(normal, -radius * groove * Math.cos(a) * (1 - 0.22 * t));
        const color = ivory
          .clone()
          .lerp(straw, 0.18 + 0.42 * Math.cos(a) ** 2 + 0.22 * (1 - t))
          .lerp(wet, 1 - THREE.MathUtils.smoothstep(t, 0.075, 0.105 + 0.009 * Math.sin(3 * a)));
        vertex(point, color, sides + 2, i && j && j !== sides / 2 + 1);
      }
    }
  });
}

function feather(root) {
  cutQuill(root);
  const plume = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.79,
    sheen: 0.55,
    sheenColor: new THREE.Color('#e8b9b9'),
    sheenRoughness: 0.64,
  });
  const random = randomSequence(1603);
  const blush = new THREE.Color('#e4b4a9'),
    wine = new THREE.Color('#85405b');
  const rose = new THREE.Color('#bb747b'),
    cream = new THREE.Color('#ffe6cf');
  // The outer vane of a primary flight feather is narrow and taut. The inner
  // web has a full shoulder and a longer, slightly scalloped trailing edge.
  surface(root, plume, (vertex) => {
    for (const side of [-1, 1]) {
      const outer = side > 0;
      const gaps = outer
        ? [
            [0.22, 0.007],
            [0.68, 0.011],
            [0.87, 0.006],
          ]
        : [
            [0.108, 0.014],
            [0.32, 0.006],
            [0.36, 0.01],
            [0.573, 0.017],
            [0.81, 0.009],
            [0.923, 0.006],
          ];
      const count = 242,
        steps = 9;
      // Adjacent barbs hook together into a continuous web. Separate a few
      // bundles towards the edge without punching holes through the vane.
      const edges = [];
      const cuts = new Set(gaps.map(([g]) => Math.ceil(g * count)));
      for (let i = 0; i <= count; i++) {
        const u = i / count;
        const t = (outer ? 0.305 : 0.285) * (1 - u) + 0.997 * u;
        const split = gaps.reduce((d, [g, w]) => d + w * Math.sign(u - g) * Math.exp(-Math.abs(u - g) * 91), 0);
        const shoulder = 1 - Math.exp(-u * (outer ? 9 : 28));
        const taper = (1 - u ** (outer ? 2.1 : 1.45)) ** (outer ? 0.77 : 0.66);
        const width = (outer ? 0.234 : 0.468) * shoulder * taper;
        const reach = width * (0.994 + 0.019 * random() + 0.012 * Math.sin(36 * u) + 0.009 * Math.sin(87 * u));
        const sweep = (0.055 + (outer ? 0.096 : 0.08) * Math.sin(Math.PI * u)) * (1 - u) ** 0.73;
        const shade = (0.85 + 0.23 * random()) * (1 + 0.065 * Math.sin(47 * u) + 0.045 * Math.cos(116 * u));
        const color = blush
          .clone()
          .lerp(rose, THREE.MathUtils.smoothstep(u, 0, 0.29))
          .lerp(wine, THREE.MathUtils.smoothstep(u, 0.31, 0.96));
        for (let j = 0; j <= steps; j++) {
          const f = j / steps;
          const along = Math.min(0.9999, t + sweep * f * (0.79 + 0.21 * f) + split * f ** 2);
          const { centre, across, normal } = frame(along);
          const point = centre
            .addScaledVector(across, side * reach * f)
            .addScaledVector(
              normal,
              reach * (0.26 * Math.sin(Math.PI * f) - 0.22 * f ** 3 + 0.047 * Math.sin(32 * u) * f),
            );
          const tint = color
            .clone()
            .lerp(cream, 0.12 * f ** 5 + 0.095 * Math.exp(-f * 16))
            .multiplyScalar(shade * (outer ? 0.92 : 1.06) * (0.77 + 0.28 * f));
          if (i) {
            const separation = cuts.has(i) ? 0.94 * f ** 2 : 0;
            vertex(edges[j].lerp(point, separation), tint, 2, false);
            vertex(point, tint.multiplyScalar(0.81), 2, j);
          }
          edges[j] = point;
        }
      }
    }
    // Wisps of loose down around the stripped base, each with its own curl.
    for (let i = 0; i < 162; i++) {
      const { centre, across, normal, tangent } = frame(0.228 + random() * 0.128);
      const reach = (i % 2 ? 1 : -1) * (0.048 + random() * 0.155);
      const length = 0.1 + 0.34 * random(),
        roll = tau * random();
      const color = blush.clone().lerp(cream, random() * 0.87);
      for (let j = 0; j <= 10; j++) {
        const f = j / 10;
        const p = centre
          .clone()
          .addScaledVector(tangent, length * f)
          .addScaledVector(across, reach * (Math.sin(f * 2.1) + 0.13 * f * Math.sin(f * 9 + roll)))
          .addScaledVector(normal, f * (0.038 * Math.cos(roll) + 0.023 * Math.sin(roll + 7 * f)));
        const w = 0.0068 * (1.01 - f);
        vertex(p.clone().addScaledVector(across, -w), color, 2, false);
        vertex(p.addScaledVector(across, w), color, 2, j);
      }
    }
  });
}

export function createQuill() {
  const root = new THREE.Group();
  root.name = 'feather-quill-and-inkwell';
  root.userData.quillPick = true;
  const brass = new THREE.MeshStandardMaterial({ color: '#b8864d', roughness: 0.36, metalness: 0.76 });
  const gilt = new THREE.MeshStandardMaterial({ color: '#e1b776', roughness: 0.31, metalness: 0.78 });
  inkwell(group(root, 0, 0, 0, -2.57), brass, gilt);
  feather(root);
  batch(root);
  return {
    group: root,
    anchor: () => root.localToWorld(axis.getPointAt(0.62)),
    place(viewWidth, portrait, bookSpineX) {
      // Leave the full swing of the left cover clear, including in close
      // view. On phones the inkwell can tuck behind the nameplate.
      const scale = portrait ? THREE.MathUtils.clamp((viewWidth - 4.1) * 0.19, 0.53, 0.65) : 0.84;
      const x = portrait ? 1.32 : bookSpineX - 2.59;
      if (root.position.x === x && root.scale.x === scale) return false;
      root.position.set(x, 0.002, portrait ? -3.17 : -1.3);
      root.rotation.y = portrait ? 0.57 : 0.295;
      root.scale.setScalar(scale);
      root.updateMatrixWorld(true);
      return true;
    },
  };
}
