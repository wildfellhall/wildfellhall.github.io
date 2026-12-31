import * as THREE from 'three';
import { smoothPeriodicNormals } from './furniture-profiles.js';
import { antiqueFinishes } from './globe-finishes.js';
import { batch, bead, box, mesh, randomSequence, turn, wire } from './globe-workshop.js';

const tau = Math.PI * 2;

function brassFinishes() {
  const { brass } = antiqueFinishes(randomSequence(1872));
  // The same alloy is darker in the cuts. Contact has polished the ribs,
  // the beads on the rim, and the high points of the central flower.
  function metal(name, tint, roughness, strength) {
    return new THREE.MeshStandardMaterial({
      ...brass,
      name,
      color: tint,
      roughness,
      bumpScale: 0.0012,
      metalness: 0.98,
      envMapIntensity: strength,
    });
  }
  return {
    body: metal('aged cast brass', '#ffedc4', 0.92, 1.26),
    edge: metal('polished brass relief', '#fff9df', 0.64, 1.9),
    recess: metal('patinated brass recesses', '#9a744f', 1, 0.72),
    slot: new THREE.MeshStandardMaterial({ color: '#22180f', roughness: 0.98 }),
  };
}

function ring(parent, material, r, thickness, z, y = 0) {
  mesh(parent, new THREE.TorusGeometry(r, thickness, 8, 56), material, 0, y, z);
}

// A shield cut from sheet brass, with a shaped head and a narrower tail
// around the keyway. All depths are measured from the door face.
function escutcheon(parent, m) {
  const side = [
    [0, 0.67],
    [0.089, 0.589],
    [0.096, 0.512],
    [0.182, 0.47],
    [0.166, 0.388],
    [0.25, 0.334],
    [0.238, 0.237],
    [0.308, 0.115],
    [0.32, 0],
    [0.27, -0.182],
    [0.193, -0.308],
    [0.159, -0.41],
    [0.207, -0.548],
    [0.174, -0.693],
    [0.098, -0.744],
    [0.085, -0.85],
    [0, -0.95],
  ];
  const rim = [
    ...side,
    ...side
      .slice(1, -1)
      .reverse()
      .map(([x, y]) => [-x, y]),
  ];
  const shape = new THREE.Shape(rim.map(([x, y]) => new THREE.Vector2(x, y)));
  mesh(
    parent,
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.036,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 3,
    }),
    m.body,
    0,
    0,
    0.008,
  );
  wire(
    parent,
    m.edge,
    rim.map(([x, y]) => [x * 0.93, y * 0.957, 0.057]),
    0.012,
    true,
  );
  for (const s of [-1, 1]) {
    wire(
      parent,
      m.edge,
      [
        [0, 0.32, 0.064],
        [0.106 * s, 0.384, 0.064],
        [0.122 * s, 0.441, 0.064],
        [0.053 * s, 0.43, 0.064],
        [0.068 * s, 0.398, 0.064],
      ],
      0.012,
    );
    bead(parent, m.edge, 0.103 * s, -0.362, 0.064, 0.029, 0.092, 0.018).rotation.z = -0.49 * s;
  }
  for (const [y, a] of [
    [0.536, 0.73],
    [-0.8, -0.5],
  ]) {
    bead(parent, m.edge, 0, y, 0.066, 0.044, 0.044, 0.017);
    box(parent, m.recess, 0.073, 0.01, 0.005, 0, y, 0.082).rotation.z = a;
  }
  ring(parent, m.edge, 0.136, 0.014, 0.067, -0.561);
  // The keyhole is cut through the inner disc, leaving a bevel that
  // catches light above the dark cavity, even at a grazing angle.
  const disc = new THREE.Shape();
  disc.absarc(0, 0, 0.128, 0, tau, true);
  const key = new THREE.Shape();
  key.absarc(0, 0.04, 0.049, -Math.PI / 3, (4 * Math.PI) / 3, false);
  key.lineTo(-0.042, -0.091);
  key.lineTo(0.042, -0.091);
  key.closePath();
  disc.holes.push(key);
  mesh(
    parent,
    new THREE.ExtrudeGeometry(disc, {
      depth: 0.015,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
      curveSegments: 24,
    }),
    m.body,
    0,
    -0.561,
    0.059,
  );
  mesh(parent, new THREE.CircleGeometry(0.116, 32), m.slot, 0, -0.561, 0.06);
}

// Sweep a lobed grip around the spindle. The scallops taper into the two
// collars and the radial cuts on the convex face follow the same petals.
function chasedGrip() {
  const profile = [
    [0.092, 0.326, 0],
    [0.151, 0.345, 0.006],
    [0.199, 0.37, 0.012],
    [0.238, 0.407, 0.016],
    [0.253, 0.451, 0.015],
    [0.259, 0.49, 0.009],
    [0.26, 0.506, 0],
    [0.259, 0.536, 0],
    [0.25, 0.552, 0],
    [0.219, 0.568, 0],
    [0.204, 0.577, 0.002],
    [0.173, 0.588, 0.012],
    [0.132, 0.597, 0.017],
    [0.08, 0.603, 0.009],
    [0.067, 0.605, 0],
    [0, 0.607, 0],
  ];
  const segments = 144;
  const geometry = new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r, z)),
    segments,
  );
  const { position, uv } = geometry.attributes;
  for (let i = 0; i <= segments; i++) {
    const a = (tau * i) / segments;
    const ridge = (0.5 + 0.5 * Math.cos(12 * a)) ** 0.7;
    for (let j = 0; j < profile.length; j++) {
      const [r, z, amplitude] = profile[j];
      const radius = r + (z < 0.506 ? amplitude * ridge : 0);
      const depth = z + (z > 0.568 ? amplitude * ridge : 0);
      const k = i * profile.length + j;
      position.setXYZ(k, radius * Math.sin(a), depth, radius * Math.cos(a));
      uv.setXY(k, (i / segments) * 2, (z - 0.326) * 3 + 0.5 * r);
    }
  }
  geometry.computeVertexNormals();
  smoothPeriodicNormals(geometry, profile.length, segments + 1, profile.length, 1);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

export function doorHardware() {
  const parent = new THREE.Group();
  const m = brassFinishes();
  escutcheon(parent, m);
  const spindle = turn(
    parent,
    m.body,
    [
      [0, 0.049],
      [0.29, 0.049],
      [0.294, 0.075],
      [0.269, 0.092],
      [0.229, 0.106],
      [0.222, 0.128],
      [0.191, 0.154],
      [0.157, 0.168],
      [0.145, 0.18],
      [0.133, 0.193],
      [0.103, 0.203],
      [0.089, 0.265],
      [0.096, 0.302],
      [0.146, 0.318],
      [0.155, 0.348],
      [0, 0.35],
    ],
    0,
    0,
    0,
    56,
  );
  spindle.rotation.x = Math.PI / 2;
  mesh(parent, chasedGrip(), m.body);
  for (const [r, depth, thickness, material] of [
    [0.276, 0.092, 0.013, m.edge],
    [0.236, 0.109, 0.012, m.recess],
    [0.182, 0.153, 0.009, m.edge],
    [0.104, 0.217, 0.012, m.edge],
    [0.102, 0.294, 0.013, m.edge],
    [0.148, 0.34, 0.013, m.edge],
    [0.26, 0.501, 0.009, m.edge],
    [0.261, 0.519, 0.009, m.recess],
    [0.257, 0.537, 0.009, m.edge],
    [0.223, 0.57, 0.009, m.edge],
    [0.205, 0.574, 0.007, m.recess],
    [0.067, 0.607, 0.008, m.edge],
  ])
    ring(parent, material, r, thickness, depth);
  for (let i = 0; i < 32; i++) {
    const a = (tau * i) / 32;
    bead(parent, m.edge, 0.243 * Math.cos(a), 0.243 * Math.sin(a), 0.115, 0.016);
  }
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    const petal = bead(parent, m.edge, 0.134 * Math.cos(a), 0.134 * Math.sin(a), 0.605, 0.063, 0.022, 0.014);
    petal.rotation.z = a;
    petal.rotateY(0.16);
  }
  bead(parent, m.edge, 0, 0, 0.607, 0.054, 0.054, 0.022);
  batch(parent);
  parent.name = 'chased-brass-doorknob-and-keyhole';
  return { parent, finishes: m };
}
