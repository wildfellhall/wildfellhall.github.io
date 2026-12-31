import * as THREE from 'three';
import { bead, mesh } from './globe-workshop.js';

const tau = Math.PI * 2;

export function scroll(parent, finish, points, thickness) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  mesh(parent, new THREE.TubeGeometry(path, points.length * 8, thickness, 9), finish);
  bead(parent, finish, ...points.at(-1), thickness * 1.08);
}

// The cross-section of each lobed leaf rises either side of a cut vein.
// Its heel and edges disappear a little way into the backing timber.
export function leaf(parent, finish, x, y, z, angle, length, width) {
  const geometry = new THREE.PlaneGeometry(1, 1, 20, 10);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const t = uv.getX(i),
      s = uv.getY(i) * 2 - 1;
    const lobe = 0.88 - 0.12 * Math.cos(8 * Math.PI * t);
    const envelope = Math.sin(Math.PI * t) ** 0.72;
    const rib = (1 - s * s) * (1 - 0.48 * Math.exp(-s * s * 42));
    position.setXYZ(
      i,
      t * length,
      s * width * envelope * lobe + 0.23 * width * t * t,
      width * 0.91 * envelope * rib - 0.006,
    );
  }
  geometry.computeVertexNormals();
  mesh(parent, geometry, finish, x, y, z).rotation.z = angle;
}

export function flower(parent, finish, x, y, z, radius) {
  for (const [count, scale, level] of [
    [8, 1, 0],
    [6, 0.63, 0.21],
    [4, 0.35, 0.36],
  ]) {
    for (let i = 0; i < count; i++) {
      const a = (i * tau) / count + scale * 3;
      const r = radius * scale;
      const petal = bead(
        parent,
        finish,
        x + r * 0.55 * Math.cos(a),
        y + r * 0.55 * Math.sin(a),
        z + radius * (0.09 + level),
        r * 0.49,
        r * 0.34,
        radius * 0.19,
      );
      petal.rotation.z = a + 0.34;
      petal.rotateY(-0.21);
    }
  }
  bead(parent, finish, x, y, z + radius * 0.5, radius * 0.15);
}

// A carved garland with two returning volutes, used at different scales
// on the frieze and the middle rail.
export function garland(parent, m, y, z, span) {
  const unit = span / 2;
  for (const side of [-1, 1]) {
    const path = [
      [0, 0],
      [0.47, -0.081],
      [1, -0.153],
      [1.55, 0.091],
      [1.83, 0.121],
      [1.97, -0.024],
      [1.9, -0.177],
      [1.73, -0.143],
      [1.77, -0.051],
    ];
    scroll(
      parent,
      m.ivory,
      path.map(([a, b]) => [side * a * unit, y + b * unit, z + 0.019]),
      0.046 * unit,
    );
    for (let i = 0; i < 6; i++) {
      const u = 0.16 + 0.145 * i;
      const x = side * 1.56 * u * unit;
      const h = y + (0.09 * u - 0.185 * Math.sin(u * Math.PI)) * unit;
      for (const s of [-1, 1]) {
        const angle = 0.8 * s - 0.33 * Math.cos(u * Math.PI);
        leaf(
          parent,
          m.ivory,
          x,
          h,
          z,
          side === 1 ? angle : Math.PI - angle,
          (0.34 + 0.055 * Math.sin(u * Math.PI)) * unit,
          0.125 * unit,
        );
      }
    }
    flower(parent, m.ivory, side * 1.79 * unit, y - 0.088 * unit, z, 0.092 * unit);
  }
  flower(parent, m.ivory, 0, y, z, 0.296 * unit);
}

export function pendant(parent, m, x, y, z) {
  // Carved ribbons rise from the rose to the arch shoulders.
  for (const side of [-1, 1]) {
    scroll(
      parent,
      m.ivory,
      [
        [x, y, z],
        [x + side * 0.3, y - 0.13, z + 0.03],
        [x + side * 0.55, y - 0.045, z + 0.044],
        [x + side * 0.591, y + 0.124, z + 0.03],
        [x + side * 0.473, y + 0.17, z + 0.02],
        [x + side * 0.446, y + 0.079, z],
      ],
      0.038,
    );
    leaf(parent, m.ivory, x + side * 0.14, y + 0.04, z, Math.PI / 2 - side * 0.53, 0.39, 0.13);
  }
  scroll(
    parent,
    m.ivory,
    [
      [x, y, z],
      [x, y - 0.54, z + 0.029],
      [x, y - 1.31, z],
    ],
    0.029,
  );
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1])
      leaf(
        parent,
        m.ivory,
        x,
        y - 0.19 - i * 0.26,
        z,
        -Math.PI / 2 + side * (0.84 - i * 0.085),
        0.52 - i * 0.05,
        0.144 - i * 0.018,
      );
  }
  flower(parent, m.ivory, x, y, z, 0.253);
  flower(parent, m.ivory, x, y - 1.32, z, 0.12);
  bead(parent, m.ivory, x, y - 1.52, z + 0.042, 0.062, 0.129, 0.059);
}

export function shell(parent, m, y, z) {
  // Fan ribs swell toward their scalloped ends. The base disappears
  // into the cap moulding, with paired scrolls on either side.
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.225,
      r = 0.8 - 0.009 * i * i;
    const rib = bead(parent, m.ivory, 0.51 * r * Math.sin(a), y + 0.51 * r * Math.cos(a), z, 0.098, 0.54 * r, 0.112);
    rib.rotation.z = -a;
  }
  for (const s of [-1, 1]) {
    scroll(
      parent,
      m.ivory,
      [
        [0.12 * s, y, z],
        [0.56 * s, y + 0.14, z],
        [0.9 * s, y + 0.38, z],
        [1.09 * s, y + 0.25, z],
        [0.975 * s, y + 0.135, z],
        [0.92 * s, y + 0.222, z],
      ],
      0.066,
    );
  }
  flower(parent, m.ivory, 0, y + 0.09, z + 0.096, 0.181);
}

export function cornerRose(parent, m, x, y, z) {
  flower(parent, m.ivory, x, y, z, 0.215);
}
