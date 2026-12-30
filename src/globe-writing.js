import * as THREE from 'three';
import { bead, box, group, mesh, paintedTexture, wire } from './globe-workshop.js';

export function journal(desk, m) {
  const book = group(desk, .013, .468, .047, -.19);
  const paper = paintedTexture(224, 312, (c, random) => {
    const wash = c.createLinearGradient(0, 0, 224, 0);
    wash.addColorStop(0, '#a58259'); wash.addColorStop(.18, '#f3d495');
    wash.addColorStop(.61, '#ffefd1'); wash.addColorStop(1, '#e6c699');
    c.fillStyle = wash; c.fillRect(0, 0, 224, 312);
    c.strokeStyle = '#996030'; c.lineWidth = 3; c.strokeRect(14, 14, 195, 284);
    // At this scale a few tapered strokes of umber imply lines of ink.
    c.strokeStyle = '#643823c4'; c.lineWidth = 4;
    for (let row = 0; row < 10; row++) {
      const y = 49 + row * 23, end = 183 - (row % 4 === 3 ? random() * 68 : 0);
      c.beginPath(); c.moveTo(36, y);
      for (let x = 40; x < end; x += 5) c.lineTo(x, y - 8 * random() ** 3);
      c.stroke();
    }
  });
  const ink = m.matte('#fffaeb', { map: paper });
  for (const side of [-1, 1]) {
    box(book, m.velvet, .143, .012, .191, side * .071, .006, 0, .004);
    // Bend the entire page block over its binding, with an extra turned-up
    // corner on the last leaf. Keep the page edges visible below the leaf.
    for (const loose of [false, true]) {
      const pages = new THREE.BoxGeometry(.133, loose ? .003 : .017, .18, 14, 1, 8);
      const { position, uv, normal } = pages.attributes;
      for (let i = 0; i < position.count; i++) {
        // Box vertices are Float32. Roundoff at the spine must not send
        // the fractional power of u below the start of the page.
        const u = THREE.MathUtils.clamp(position.getX(i) / .133 + .5, 0, 1);
        const v = THREE.MathUtils.clamp(position.getZ(i) / .18 + .5, 0, 1);
        const bow = Math.sin(Math.PI * u ** .68) * .013;
        const curl = loose ? .011 * Math.pow(u * v, 4) : 0;
        const y = position.getY(i) + bow + curl + (loose ? .029 : .019);
        position.setXYZ(i, position.getX(i), y, position.getZ(i));
        if (normal.getY(i) > 0) uv.setXY(i, u, v);
      }
      pages.computeVertexNormals();
      mesh(book, pages, loose ? ink : m.paper, side * .067, 0, 0).rotation.y = side < 0 ? Math.PI : 0;
    }
  }
  wire(book, m.velvet, [[0, .034, -.078], [0, .034, .046], [.002, .029, .092],
    [.018, .005, .11], [.022, .004, .136]], .0038);
}

export function quill(ink, m) {
  const shaft = t => [.022 + .079 * t + .039 * t * t, .116 + t * .184, .012 * t];
  wire(ink, m.gilt, [[0, .061, 0], shaft(0), shaft(.44), shaft(.72), shaft(1)], .0038);
  const plume = new THREE.PlaneGeometry(1, 1, 6, 42);
  const { position, uv } = plume.attributes;
  for (let i = 0; i < uv.count; i++) {
    const side = 2 * uv.getX(i) - 1, t = uv.getY(i);
    const slit = Math.sin(t * 57 + Math.sign(side)) > .88 ? .47 : 1;
    const width = .029 * Math.sin(Math.PI * t) ** .68 * slit;
    const [x, y, z] = shaft(t);
    position.setXYZ(i, x + side * width, y + (.4 * Math.abs(side) - .67 * side) * width,
      z - width * Math.abs(side) * .42);
  }
  plume.computeVertexNormals();
  mesh(ink, plume, m.paper);
}

export function drawerFronts(desk, m) {
  // Let the shadow line stand proud of the carcass. Two little cast bosses
  // support each bowed handle and a separate escutcheon sits in the centre.
  for (const x of [-.254, 0, .254]) {
    const drawer = group(desk, x, .357, .18);
    box(drawer, m.cherry, .234, .092, .021, 0, 0, 0, .008);
    box(drawer, m.ebony, .207, .066, .008, 0, 0, .011, .004);
    box(drawer, m.walnut, .194, .055, .013, 0, 0, .015, .005);
    if (!x) {
      bead(drawer, m.gilt, 0, 0, .022, .026, .023, .005);
      bead(drawer, m.ebony, 0, .004, .029, .007, .009, .003);
      box(drawer, m.ebony, .007, .013, .005, 0, -.008, .029);
      continue;
    }
    for (const s of [-1, 1]) bead(drawer, m.gilt, .043 * s, .008, .024, .013, .012, .008);
    wire(drawer, m.gilt, [[-.043, .008, .029], [-.033, -.011, .037], [0, -.018, .039],
      [.033, -.011, .037], [.043, .008, .029]], .0056);
  }
}
