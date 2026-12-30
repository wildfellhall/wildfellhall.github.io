import * as THREE from 'three';
import { antiqueFinishes } from './globe-finishes.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function randomSequence(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export function paintedTexture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), randomSequence(1848));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function palette() {
  const { wood, brass, frost } = antiqueFinishes(randomSequence(1872));
  const silk = paintedTexture(128, 128, (ctx, random) => {
    ctx.fillStyle = '#ecdcd8'; ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i++) {
      ctx.fillStyle = 'rgba(110,60,55,' + random() * .23 + ')';
      ctx.fillRect(i, 0, 1, 128); ctx.fillRect(0, i, 128, 1);
    }
  });
  const matte = (color, options) => new THREE.MeshStandardMaterial({ color, roughness: .76, ...options });
  const timber = color => new THREE.MeshPhysicalMaterial({ color, ...wood, bumpScale: .003,
    clearcoat: .27, clearcoatRoughness: .32, clearcoatRoughnessMap: wood.roughnessMap });
  const cloth = color => new THREE.MeshPhysicalMaterial({ color, map: silk, bumpMap: silk, bumpScale: .001,
    sheen: .72, sheenColor: new THREE.Color('#ffe1d2'), sheenRoughness: .52, side: THREE.DoubleSide });
  return {
    matte, walnut: timber('#e5d8cb'), cherry: timber('#ffe9ce'), ebony: timber('#805c51'),
    brass: matte('#e7d5b7', { ...brass, bumpScale: .0018 }),
    gilt: matte('#fff6dc', { ...brass, bumpScale: .001, roughness: .82, envMapIntensity: 1.23 }),
    rose: cloth('#d78a92'), velvet: cloth('#a84d66'), paper: matte('#f8e3ba'),
    snow: matte('#f8fbff', { ...frost, bumpScale: .0025 }),
  };
}

export function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(x, y, z);
  parent.add(item);
  return item;
}

export function group(parent, x, y, z, turn = 0) {
  const piece = new THREE.Group();
  piece.position.set(x, y, z); piece.rotation.y = turn;
  parent.add(piece);
  return piece;
}

export function box(parent, mat, w, h, d, x, y, z, bevel = 0) {
  const geometry = bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new THREE.BoxGeometry(w, h, d);
  if (mat.isMeshPhysicalMaterial && mat.clearcoat) {
    const { position, uv, normal } = geometry.attributes;
    // Long stiles have vertical grain. On the other faces follow the board.
    for (let i = 0; i < uv.count; i++) {
      const top = Math.abs(normal.getY(i)) > .6;
      const side = Math.abs(normal.getX(i)) > .6;
      const a = side ? position.getZ(i) : position.getX(i);
      const b = top ? position.getZ(i) : position.getY(i);
      const upright = !top && h > Math.max(w, d);
      uv.setXY(i, (upright ? b : a) * 1.27 + x, (upright ? a : b) * 3.1 + y);
    }
  }
  return mesh(parent, geometry, mat, x, y, z);
}

export function bead(parent, mat, x, y, z, rx, ry = rx, rz = rx) {
  const item = mesh(parent, new THREE.SphereGeometry(1, 12, 8), mat, x, y, z);
  item.scale.set(rx, ry, rz);
  return item;
}

export function turn(parent, mat, profile, x = 0, y = 0, z = 0, sides = 32) {
  return mesh(parent, new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), sides), mat, x, y, z);
}

export function wire(parent, mat, points, radius, closed = false) {
  const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
  return mesh(parent, new THREE.TubeGeometry(path, Math.max(12, points.length * 3), radius, 6, closed), mat);
}

// Batch the fixed joinery, books, beadwork and flowers by finish. In particular,
// the hundreds of little brass details should not each require a draw call.
export function batch(root) {
  const byMaterial = new Map();
  root.updateMatrixWorld(true);
  root.traverse(part => {
    if (!part.isMesh) return;
    const geometry = part.geometry;
    geometry.applyMatrix4(part.matrixWorld);
    if (!byMaterial.has(part.material)) byMaterial.set(part.material, []);
    byMaterial.get(part.material).push(geometry.index ? geometry : geometry.setIndex(
      Array.from({ length: geometry.attributes.position.count }, (_, i) => i)));
  });
  root.clear();
  for (const [material, pieces] of byMaterial) {
    const part = mesh(root, mergeGeometries(pieces), material);
    part.receiveShadow = part.castShadow = !material.isMeshBasicMaterial;
    pieces.forEach(piece => piece.dispose());
  }
}
