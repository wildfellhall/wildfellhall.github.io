import * as THREE from 'three';
import { batch, bead, box, group, mesh, turn, wire } from './globe-workshop.js';
import { ivoryMaps, applyWoodCoordinates, continuousWood } from './wood-finish.js';
import { flower, leaf, scroll } from './door-carving.js';
import { cushion, loop, paddedBack, rolledArm, surface, upholstery } from './chair-upholstery.js';

// Recline the middle of the upholstered back. Let the wings return toward
// the sitter, carrying the woodwork, nailheads and fabric around together.
function backZ(x, y) {
  return -1.68 - 0.12 * (y - 3) + 0.082 * x * x;
}

function backOutline() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 8.137);
  const curves = [
    [0, 8.137, 0.96, 8.137, 0.88, 7.61, 1.55, 7.536],
    [1.55, 7.536, 2.032, 7.456, 2.31, 7.01, 2.032, 6.19],
    [2.032, 6.19, 1.59, 4.82, 1.74, 4.53, 1.717, 3.28],
    [1.717, 3.28, 1.67, 2.87, 1.1, 3.03, 0, 3.03],
  ];
  for (const curve of curves) shape.bezierCurveTo(...curve.slice(2));
  for (const [x, y, a, b, c, d] of curves.reverse()) shape.bezierCurveTo(-c, d, -a, b, -x, y);
  return loop(shape, 324);
}

function backRail(parent, m, outline) {
  // An ogee moulding, a recessed quirk and a raised bead run continuously
  // from the crest, around the shoulders, and below the loose cushion.
  const face = [
    [-0.038, 0.073],
    [-0.006, 0.132],
    [0.065, 0.15],
    [0.09, 0.167],
    [0.113, 0.213],
    [0.15, 0.224],
    [0.176, 0.198],
    [0.183, 0.169],
    [0.208, 0.158],
    [0.23, 0.173],
    [0.256, 0.18],
    [0.284, 0.166],
    [0.302, 0.125],
    [0.31, 0.06],
  ];
  const profile = [
    ...face,
    ...face
      .slice()
      .reverse()
      .map(([w, z]) => [w, -z]),
    face[0],
  ];
  const steps = outline.length - 1;
  const around = ({ x, y, nx, ny }, offset, z) => {
    const px = x + nx * offset,
      py = y + ny * offset;
    return [px, py, backZ(px, py) + z];
  };
  mesh(
    parent,
    surface(steps, profile.length - 1, (u, v) => {
      const [w, z] = profile[Math.round(v * (profile.length - 1))];
      return [...around(outline[Math.round(u * steps)], w, z), u, v];
    }),
    m.ivory,
  );
  for (const sign of [-1, 1]) {
    const path = (offset, z) =>
      outline
        .slice(0, -1)
        .filter((_, i) => i % 3 === 0)
        .map((p) => around(p, offset, sign * z));
    wire(parent, m.piping, path(-0.022, 0.15), 0.038, true);
    wire(parent, m.gold, path(0.2, 0.162), 0.012, true);
    for (let i = 0; i < steps; i += 3) {
      bead(parent, m.gold, ...around(outline[i], 0.051, sign * 0.15), 0.031);
    }
  }
}

// Both faces of the crown are carved. The rose sits between two open
// scrolls and the lower sprays follow the splayed shoulders.
function crown(parent, m, sign) {
  const relief = group(parent, 0, 8.206, backZ(0, 8.206), sign < 0 ? Math.PI : 0);
  const ivory = m.ivory;
  for (const s of [-1, 1]) {
    const stem = [
      [0, 0.057],
      [0.34, 0.35],
      [0.644, 0.417],
      [0.758, 0.31],
      [0.691, 0.189],
      [0.586, 0.237],
      [0.603, 0.302],
    ];
    scroll(
      relief,
      ivory,
      stem.map(([x, y]) => [x * s, y, 0.068]),
      0.081,
    );
    const shoulder = [
      [0.12, 0.11],
      [0.63, 0.163],
      [1.18, -0.217],
      [1.64, -0.39],
      [1.945, -0.35],
      [1.995, -0.19],
      [1.875, -0.133],
      [1.809, -0.22],
    ];
    scroll(
      relief,
      ivory,
      shoulder.map(([x, y]) => [x * s, y, 0.11 + sign * (0.082 * x * x - 0.12 * y)]),
      0.075,
    );
    for (let i = 0; i < 6; i++) {
      const x = 0.22 + 0.226 * i,
        y = 0.119 - 0.532 * THREE.MathUtils.smoothstep(x, 0.37, 1.55);
      const angle = 0.49 - i * 0.06;
      leaf(
        relief,
        ivory,
        x * s,
        y,
        0.13 + sign * (0.082 * x * x - 0.12 * y),
        s > 0 ? angle : Math.PI - angle,
        0.41 - 0.019 * i,
        0.13,
      );
    }
    const corner = group(relief, s * 1.83, -0.504, 0.19 + sign * 0.346);
    corner.rotation.y = -sign * s * 0.29;
    flower(corner, ivory, 0, 0, 0, 0.203);
    leaf(corner, ivory, 0.04 * s, -0.062, -0.014, -Math.PI / 2 + 0.72 * s, 0.385, 0.107);
  }
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.315;
    const petal = bead(
      relief,
      ivory,
      0.33 * Math.sin(a),
      0.13 + 0.31 * Math.cos(a),
      0.017,
      0.111,
      0.265 - 0.013 * i * i,
      0.084,
    );
    petal.rotation.z = -a;
  }
  flower(relief, ivory, 0, 0.15, 0.138, 0.36);
}

function legs(parent, m) {
  for (const side of [-1, 1])
    for (const front of [-1, 1]) {
      // A cabriole knee, a swept ankle and a scroll foot. Front feet rest
      // on the raised carpet. The rear pair extend down to the parquet.
      const base = front > 0 ? 0.09 : 0;
      const profile = [
        [0, base],
        [0.133, base],
        [0.192, base + 0.055],
        [0.205, base + 0.139],
        [0.146, base + 0.232],
        [0.11, 0.512],
        [0.092, 0.754],
        [0.108, 1.047],
        [0.14, 1.385],
        [0.165, 1.68],
        [0.214, 1.989],
        [0.268, 2.264],
        [0.282, 2.488],
        [0.242, 2.694],
        [0, 2.786],
      ];
      const curve = new THREE.SplineCurve(profile.slice(1, -1).map(([r, y]) => new THREE.Vector2(r, y)));
      const leg = turn(
        parent,
        m.ivory,
        [profile[0], ...curve.getPoints(52).map((p) => [p.x, p.y]), profile.at(-1)],
        0,
        0,
        0,
        24,
      );
      const { position } = leg.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const y = position.getY(i);
        const sweep = 0.137 * Math.cos(2.82 * (y - 0.141)) - 0.078 * THREE.MathUtils.smoothstep(y, 2.15, 2.76);
        position.setX(i, position.getX(i) + side * (1.812 + sweep * 0.75));
        position.setZ(i, position.getZ(i) + front * (1.462 + sweep) + 0.105);
      }
      leg.geometry.computeVertexNormals();
      const foot = group(parent, side * 1.915, base + 0.125, front * 1.598 + 0.105, front < 0 ? Math.PI : 0);
      for (const dir of [-1, 1]) {
        scroll(
          foot,
          m.ivory,
          [
            [0, 0.142, 0.06],
            [0.115 * dir, 0.07, 0.145],
            [0.097 * dir, -0.018, 0.178],
            [0.044 * dir, 0.002, 0.2],
          ],
          0.028,
        );
      }
      bead(foot, m.ivory, 0, 0.039, 0.178, 0.044, 0.088, 0.041);
      const knee = group(parent, side * 1.936, 2.435, front * 1.632 + 0.105, front < 0 ? Math.PI : 0);
      flower(knee, m.ivory, 0, 0.021, 0.237, 0.218);
      for (let j = -1; j <= 1; j++) {
        const spray = group(knee, 0, -0.062, 0.274);
        spray.rotation.x = 0.39;
        leaf(spray, m.ivory, 0, 0, 0, -Math.PI / 2 + j * 0.368, 0.663 - Math.abs(j) * 0.192, 0.093);
      }
    }
}

function base(parent, m) {
  box(parent, m.ivory, 4.394, 0.449, 3.715, 0, 2.672, 0.103, 0.175);
  box(parent, m.ivory, 4.459, 0.183, 3.829, 0, 2.852, 0.103, 0.071);
  box(parent, m.ivory, 4.335, 0.121, 3.715, 0, 2.456, 0.103, 0.055);
  for (const s of [-1, 1]) {
    const apron = group(parent, 0, 2.638, 0.103 + s * 1.856, s < 0 ? Math.PI : 0);
    flower(apron, m.ivory, 0, 0, 0.049, 0.274);
    for (const dir of [-1, 1]) {
      scroll(
        apron,
        m.ivory,
        [
          [0, 0, 0.036],
          [0.56 * dir, -0.107, 0.034],
          [1.21 * dir, 0.067, 0.03],
          [1.47 * dir, -0.041, 0.03],
          [1.338 * dir, -0.102, 0.038],
        ],
        0.039,
      );
      for (let i = 0; i < 4; i++)
        leaf(
          apron,
          m.ivory,
          dir * (0.201 + 0.216 * i),
          -0.077 + 0.017 * i,
          0.037,
          dir > 0 ? 0.536 : Math.PI - 0.536,
          0.295,
          0.092,
        );
    }
  }
  legs(parent, m);
}

export async function createArmchair() {
  const chair = new THREE.Group();
  chair.name = 'rose-velvet-armchair';
  const [map, bumpMap, roughnessMap] = await ivoryMaps();
  const m = {
    ...upholstery(),
    ivory: continuousWood(
      new THREE.MeshStandardMaterial({
        color: '#fffcf7',
        map,
        bumpMap,
        bumpScale: 0.008,
        roughnessMap,
        roughness: 0.79,
      }),
      12,
    ),
    gold: new THREE.MeshStandardMaterial({ color: '#dfad63', metalness: 0.72, roughness: 0.35 }),
  };
  const outline = backOutline();
  const back = group(chair, 0, 0.304, 0);
  back.scale.y = 0.9;
  paddedBack(back, m, outline, backZ);
  backRail(back, m, outline);
  for (const side of [-1, 1]) {
    crown(back, m, side);
    rolledArm(chair, m, side);
  }
  cushion(chair, m);
  base(chair, m);
  batch(chair);
  applyWoodCoordinates(chair);
  chair.scale.set(0.962, 1, 0.945);
  return chair;
}
