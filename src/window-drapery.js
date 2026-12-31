import * as THREE from 'three';
import { bead, mesh, paintedTexture, turn, wire } from './globe-workshop.js';

function brocade() {
  const embroidery = paintedTexture(256, 256, (c, random) => {
    c.fillStyle = '#d58997';
    c.fillRect(0, 0, 256, 256);
    for (const [x, y] of [
      [0, 0],
      [0, 256],
      [256, 0],
      [256, 256],
      [128, 128],
    ]) {
      c.save();
      c.translate(x, y);
      c.lineWidth = 3;
      c.strokeStyle = '#a6586a8a';
      c.fillStyle = '#ffd9bab8';
      for (const side of [1, -1]) {
        c.scale(side, 1);
        c.beginPath();
        c.moveTo(0, 113);
        c.bezierCurveTo(2, 46, 100, 42, 59, -19);
        c.bezierCurveTo(32, -48, 18, -12, 44, -7);
        c.bezierCurveTo(23, -34, 89, -3, 37, 34);
        c.quadraticCurveTo(9, 55, 0, 89);
        c.fill();
        c.stroke();
        for (let i = 0; i < 5; i++) {
          c.beginPath();
          c.ellipse(11 + 12 * i, -43 + (i - 2) * 12, 6, 17, -0.4 + 0.32 * i, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.beginPath();
      c.ellipse(0, -6, 12, 41, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();
    }
    for (let i = 0; i < 256; i++) {
      c.fillStyle = random() < 0.5 ? '#6f283536' : '#ffdfc835';
      c.fillRect(i, 0, 1, 256);
      c.fillRect(0, i, 256, 1);
    }
  });
  embroidery.wrapS = embroidery.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshPhysicalMaterial({
    map: embroidery,
    bumpMap: embroidery,
    bumpScale: 0.002,
    roughness: 0.81,
    sheen: 0.54,
    sheenColor: new THREE.Color('#ffa898'),
    side: THREE.DoubleSide,
  });
}

// Cut the silk in its flat UV space before gathering it. The damask and
// the sewn-on edging then follow every pleat, including at the tiebacks.
function cloth(parent, silk, point, width, length) {
  const geometry = new THREE.PlaneGeometry(1, 1, 72, 72);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i),
      v = 1 - uv.getY(i);
    position.setXYZ(i, ...point(u, v));
    uv.setXY(i, u * width, v * length);
  }
  geometry.computeVertexNormals();
  mesh(parent, geometry, silk);
}

function festoon(parent, m, side, silk) {
  const swag = (u, v) => {
    const drop = Math.sin(Math.PI * u ** 1.55) ** 1.1;
    const fold = Math.sin(9 * Math.PI * v + 0.55 * Math.sin(u * 5));
    return [
      side * (3.4 * u + (0.5 - u) * v * 0.18),
      7.16 - 0.22 * v - drop * (0.18 + 1.22 * v + 0.04 * fold),
      1.07 + drop * (0.18 + 0.108 * fold) + v * 0.04,
    ];
  };
  cloth(parent, silk, swag, 4.6, 2.5);
  for (const v of [0.92, 1])
    wire(
      parent,
      m.gold,
      Array.from({ length: 45 }, (_, i) => swag(i / 44, v)),
      0.024,
    );
  // Scalloped passementerie with a pearl at each dip.
  for (let i = 0; i < 15; i++) {
    const a = swag(i / 15, 1),
      b = swag((i + 1) / 15, 1);
    const dip = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.116, (a[2] + b[2]) / 2];
    wire(parent, m.trim, [a, dip, b], 0.016);
    bead(parent, m.cream, dip[0], dip[1] - 0.04, dip[2], 0.032, 0.064, 0.032);
  }
}

function curtain(parent, m, side, silk) {
  const panel = (u, v) => {
    const gather = Math.abs(v - 0.63) ** 0.76;
    const wave = 10.4 * Math.PI * u + 0.42 * Math.sin(8 * v + u);
    const fold = Math.sin(wave) + 0.15 * Math.cos(2 * wave);
    return [
      side * (3.46 - (0.55 + 2.47 * gather) * u + 0.1 * Math.sin(4.7 * v)),
      7.08 - 8.23 * v + v ** 5 * (0.148 * Math.cos(16 * u) + 0.31 * u),
      0.68 + (0.085 + 0.17 * gather) * fold + 0.08 * Math.sin(7 * v + u) + 0.45 * v ** 3,
    ];
  };
  cloth(parent, silk, panel, 3.1, 10);
  for (const u of [0.964, 1])
    wire(
      parent,
      m.gold,
      Array.from({ length: 48 }, (_, i) => panel(u, i / 47)),
      0.017,
    );
  // A pleated, warm ivory lining along the parted edge.
  const lace = (u, v) => {
    const [x, y, z] = panel(1, v);
    const scallop = Math.cos(72 * Math.PI * v);
    return [x - side * u * (0.133 + 0.041 * scallop), y, z - 0.04 + 0.049 * u * scallop];
  };
  const lining = new THREE.PlaneGeometry(1, 1, 2, 216);
  const { position, uv } = lining.attributes;
  for (let i = 0; i < uv.count; i++) position.setXYZ(i, ...lace(uv.getX(i), uv.getY(i)));
  lining.computeVertexNormals();
  mesh(parent, lining, m.lace);
  for (const h of [0, 0.079]) {
    wire(
      parent,
      m.gold,
      [
        [3.62 * side, 2.2 + h, 0.26],
        [3.5 * side, 1.98 + h, 0.86],
        [3.17 * side, 1.85 + h, 0.99],
        [2.88 * side, 1.94 + h, 0.95],
        [2.7 * side, 2.07 + h, 0.57],
      ],
      0.037,
    );
  }
  for (const [x, length] of [
    [2.79, 0.61],
    [3.06, 0.37],
  ]) {
    wire(
      parent,
      m.gold,
      [
        [3.06 * side, 1.91, 1],
        [x * side, 1.74, 1.08],
        [x * side, 1.9 - length, 1.13],
      ],
      0.025,
    );
    turn(
      parent,
      m.gold,
      [
        [0, 0],
        [0.082, 0],
        [0.1, -0.1],
        [0.064, -0.18],
        [0.081, -0.22],
        [0.137, -0.52],
        [0, -0.52],
      ],
      side * x,
      1.9 - length,
      1.13,
      14,
    );
  }
}

export function dressWindow(parent, finishes) {
  const m = { ...finishes, lace: new THREE.MeshStandardMaterial({ color: '#ffefda', side: THREE.DoubleSide }) };
  const silk = brocade();
  const rod = mesh(parent, new THREE.CylinderGeometry(0.05, 0.05, 7.45, 16), m.gold, 0, 7.07, 0.73);
  rod.rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const ring = mesh(
        parent,
        new THREE.TorusGeometry(0.101, 0.018, 6, 16),
        m.gold,
        side * (1.22 + i * 0.27),
        7.055,
        0.73,
      );
      ring.rotation.y = Math.PI / 2;
    }
    curtain(parent, m, side, silk);
    festoon(parent, m, side, silk);
    const end = turn(
      parent,
      m.gold,
      [
        [0, 0],
        [0.14, 0],
        [0.14, 0.07],
        [0.08, 0.1],
        [0.175, 0.24],
        [0.14, 0.35],
        [0.055, 0.46],
        [0, 0.53],
      ],
      side * 3.59,
      7.07,
      0.73,
      18,
    );
    end.rotation.z = (-side * Math.PI) / 2;
  }
  for (const x of [-3.37, 0, 3.37]) {
    const pin = mesh(parent, new THREE.CylinderGeometry(0.064, 0.064, 1.15, 10), m.gold, x, 7.05, 0.58);
    pin.rotation.x = Math.PI / 2;
    for (let i = 0; i < 9; i++) {
      const a = (i * 2 * Math.PI) / 9;
      const petal = bead(
        parent,
        m.gold,
        x + 0.144 * Math.cos(a),
        7.05 + 0.144 * Math.sin(a),
        1.17,
        0.134,
        0.065,
        0.044,
      );
      petal.rotation.z = a;
    }
    bead(parent, m.cream, x, 7.05, 1.23, 0.122);
  }
}
