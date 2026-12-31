import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PAGE_BASE, PAGE_DEPTH, SHEET_STEP } from './book-geometry.js';
import { LEAF_COUNT } from './book-motion.js';

export const COVER_WIDTH = 2.48, COVER_DEPTH = 3.50, COVER_THICKNESS = .075;
export const BOOKMARK_OVERHANG = .40;
export const CLOSED_HINGE = PAGE_BASE + LEAF_COUNT * SHEET_STEP + COVER_THICKNESS / 2 + .0015;
export const OPEN_HINGE = .040, JOINT = .06;
export const BAND_POSITIONS = [-1.28, -.67, 0, .67, 1.28];
const SECTIONS = 48, LENGTH_SEGMENTS = 160;

const RIBBON_HALF_WIDTH = .102, NOTCH = .088;

// Use the same drape for the satin and the lace. The loops projecting
// past the selvedge follow the roll of the nearest fabric edge.
function ribbonPoint(s, d, height) {
  const bend = THREE.MathUtils.smoothstep(d, 0, .213);
  const x = 1.61 + RIBBON_HALF_WIDTH * s - .10 * THREE.MathUtils.smoothstep(d, -.056, .46);
  const flat = COVER_THICKNESS / 2 + .005;
  const drop = THREE.MathUtils.lerp(flat, .004 - OPEN_HINGE, bend);
  const u = THREE.MathUtils.clamp(s, -1, 1);
  const roll = .013 * Math.sin(14 * d + .95 * u) ** 2 + .008 * (1 - u * u);
  const lip = .01 * (u + 1) * THREE.MathUtils.smoothstep(d, .29, BOOKMARK_OVERHANG);
  return new THREE.Vector3(x, drop + bend * roll + lip + height, COVER_DEPTH / 2 + d);
}

// The ribbon slips out under the last leaf, rounds the lower edge of the
// back board and settles on the desk. Build both faces and the cut edges.
export function createBookmarkGeometry() {
  const ribbon = new THREE.BoxGeometry(1, 1, 1, 24, 1, 36);
  const { position, uv } = ribbon.attributes;
  const start = PAGE_DEPTH / 2 - .055, end = COVER_DEPTH / 2 + BOOKMARK_OVERHANG;
  for (let i = 0; i < position.count; i++) {
    const s = 2 * position.getX(i), t = position.getZ(i) + .5;
    const notch = NOTCH * (1 - Math.abs(s)) * THREE.MathUtils.smoothstep(t, .64, 1);
    const z = THREE.MathUtils.lerp(start, end, t) - notch;
    const p = ribbonPoint(s, z - COVER_DEPTH / 2, position.getY(i) * .005);
    position.setXYZ(i, p.x, p.y, p.z);
    uv.setXY(i, s * .5 + .5, (z - start) / (end - start));
  }
  ribbon.computeVertexNormals();
  return ribbon;
}

export function createBookmarkLace() {
  const threads = [];
  function stitch(points, radius) {
    const path = new THREE.CatmullRomCurve3(points);
    threads.push(new THREE.TubeGeometry(path, (points.length - 1) * 3, radius, 6));
  }
  // Each scallop is stitched to the inset cord at both ends. Leave open
  // eyelets between the little fan stitches so the desk shows through.
  const seam = .86, from = (PAGE_DEPTH - COVER_DEPTH) / 2 - .01;
  const to = BOOKMARK_OVERHANG - NOTCH * (1 - seam) - .007;
  const count = 7, step = (to - from) / count;
  for (const side of [-1, 1]) {
    const at = (s, d) => ribbonPoint(side * s, d, .005);
    stitch(Array.from({ length: count * 4 + 1 }, (_, i) => at(seam, from + step * i / 4)), .0045);
    for (let i = 0; i < count; i++) {
      const loop = (s, t) => at(s, from + step * (i + t));
      stitch([loop(seam, 0), loop(1.1, .09), loop(1.24, .31), loop(1.26, .5),
        loop(1.24, .69), loop(1.1, .91), loop(seam, 1)], .0046);
      stitch([loop(1.21, .28), loop(.99, .32), loop(seam, .5),
        loop(.99, .68), loop(1.21, .72)], .0034);
      stitch([loop(seam, 0), loop(1.03, .24), loop(1.07, .5),
        loop(1.03, .76), loop(seam, 1)], .0028);
      stitch([loop(1.24, .39), loop(1.36, .5), loop(1.24, .61)], .0035);
    }
    // A fine cord follows the two bias cuts without filling in the V.
    const hem = Array.from({ length: 9 }, (_, i) => at(seam * i / 8, to - NOTCH * seam * (1 - i / 8)));
    hem.push(at(.96, BOOKMARK_OVERHANG - .009));
    stitch(hem, .0038);
  }
  const lace = mergeGeometries(threads);
  threads.forEach(thread => thread.dispose());
  return lace;
}

// A leather wrap joins the outside faces of both boards with matching
// tangents. The wrap unfolds with the front board instead of being squashed.
export function spineSection(t, openness) {
  const angle = openness * Math.PI, c = Math.cos(angle), s = Math.sin(angle);
  const frontY = THREE.MathUtils.lerp(CLOSED_HINGE, OPEN_HINGE, openness);
  const p0 = new THREE.Vector2(-JOINT * openness + .045 * c - COVER_THICKNESS / 2 * s,
    frontY + .045 * s + COVER_THICKNESS / 2 * c);
  const p3 = new THREE.Vector2(JOINT * openness + .045, OPEN_HINGE - COVER_THICKNESS / 2);
  const reach = .28 * (1 - openness * .5);
  const p1 = p0.clone().add(new THREE.Vector2(-c, -s).multiplyScalar(reach));
  const p2 = p3.clone().add(new THREE.Vector2(-reach, 0));
  const curve = new THREE.CubicBezierCurve(p0, p1, p2, p3), point = curve.getPoint(t), tangent = curve.getTangent(t);
  return { point, normal: new THREE.Vector2(tangent.y, -tangent.x) };
}

function bandRise(t, z, openness) {
  let height = 0;
  for (const band of BAND_POSITIONS) height += Math.exp(-(((z - band) / .025) ** 2)) * .014;
  return height * Math.sin(Math.PI * t) * (1 - openness);
}

export function createSpineGeometry() {
  const p = [], uv = [], indices = [], stride = LENGTH_SEGMENTS + 1, layer = (SECTIONS + 1) * stride;
  for (let side = 0; side < 2; side++) for (let i = 0; i <= SECTIONS; i++) for (let j = 0; j <= LENGTH_SEGMENTS; j++) {
    p.push(0, 0, 0); uv.push(.018 - i / SECTIONS * .28, 1 - j / LENGTH_SEGMENTS);
    if (i < SECTIONS && j < LENGTH_SEGMENTS) {
      const a = side * layer + i * stride + j, b = a + stride;
      if (!side) indices.push(a, b, a + 1, b, b + 1, a + 1);
      else indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  // Close the head, tail and both board attachments around the thin wrap.
  const edge = (a, b) => indices.push(a, a + layer, b, b, a + layer, b + layer);
  for (let i = 0; i < SECTIONS; i++) {
    edge(i * stride, (i + 1) * stride);
    edge((i + 1) * stride + LENGTH_SEGMENTS, i * stride + LENGTH_SEGMENTS);
  }
  for (let j = 0; j < LENGTH_SEGMENTS; j++) {
    edge(j + 1, j); edge(SECTIONS * stride + j, SECTIONS * stride + j + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(indices);
  updateSpineGeometry(geometry, 0); return geometry;
}

export function updateSpineGeometry(geometry, openness) {
  const p = geometry.attributes.position; let vertex = 0;
  const sections = Array.from({ length: SECTIONS + 1 }, (_, i) => spineSection(i / SECTIONS, openness));
  for (let side = 0; side < 2; side++) for (let i = 0; i <= SECTIONS; i++) for (let j = 0; j <= LENGTH_SEGMENTS; j++) {
    const { point, normal } = sections[i], z = (j / LENGTH_SEGMENTS - .5) * COVER_DEPTH;
    const height = side ? -.006 : bandRise(i / SECTIONS, z, openness);
    p.setXYZ(vertex++, point.x + normal.x * height, point.y + normal.y * height, z);
  }
  p.needsUpdate = true; geometry.computeVertexNormals(); geometry.computeBoundingSphere();
  const normals = geometry.attributes.normal;
  // The cut underside of the wrap should not tilt the outer face's normals
  // at the join with the boards' flat leather faces.
  for (const i of [0, SECTIONS]) for (let j = 1; j < LENGTH_SEGMENTS; j++) {
    const normal = sections[i].normal;
    normals.setXYZ(i * (LENGTH_SEGMENTS + 1) + j, normal.x, normal.y, 0);
  }
  normals.needsUpdate = true;
}

export function createSpineFillet() {
  return new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), SECTIONS, .0022, 6, false);
}
export function updateSpineFillet(geometry, z, openness) {
  const p = geometry.attributes.position, n = geometry.attributes.normal;
  for (let i = 0; i <= SECTIONS; i++) {
    const t = i / SECTIONS, { point, normal } = spineSection(t, openness);
    for (let j = 0; j <= 6; j++) {
      const a = j / 6 * Math.PI * 2, radius = .0022;
      const height = bandRise(t, z, openness) + .0005 + Math.cos(a) * radius;
      p.setXYZ(i * 7 + j, point.x + normal.x * height, point.y + normal.y * height, z + Math.sin(a) * radius);
      n.setXYZ(i * 7 + j, normal.x * Math.cos(a), normal.y * Math.cos(a), Math.sin(a));
    }
  }
  p.needsUpdate = n.needsUpdate = true; geometry.computeBoundingSphere();
}
