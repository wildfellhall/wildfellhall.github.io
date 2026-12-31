import * as THREE from 'three';
import { batch, bead, mesh, paintedTexture, turn, wire } from './globe-workshop.js';
import { smoothPeriodicNormals } from './furniture-profiles.js';
import { arrangeFlowers } from './garden-bouquet.js';

const tau = Math.PI * 2;

// A repeating swag of painted roses, with the rise of each stem following
// the curve of the shoulder. This is applied beneath the porcelain glaze.
function roseGarland() {
  const map = paintedTexture(1536, 768, (c, random) => {
    c.fillStyle = '#fffaf0';
    c.fillRect(0, 0, 1536, 768);
    function dab(x, y, w, h, angle, color) {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(x, y, w, h, angle, 0, tau);
      c.fill();
    }
    for (let x = 0; x < 1536; x++) {
      const a = (tau * x) / 256;
      const y = 385 - 56 * Math.cos(a);
      dab(x, y, 1.6, 1.6, 0, '#887b41');
      if (!(x % 7)) dab(x, y + 17, 2.2, 2.2, 0, '#c69954');
      if (!(x % 16)) {
        const side = x % 32 ? 1 : -1;
        dab(x + 7, y + 9 * side, 16, 5, 0.85 * side + 0.54 * Math.sin(a), random() > 0.5 ? '#99a06d' : '#66714f');
      }
    }
    for (let i = 0; i <= 12; i++) {
      const x = i * 128,
        y = i % 2 ? 436 : 329;
      for (const sign of [-1, 1]) {
        dab(x + sign * 27, y - 15, 25, 8, -0.65 * sign, '#6f8059');
        dab(x + sign * 15, y + 21, 20, 7, 0.85 * sign, '#a3a274');
      }
      for (let k = 0; k < 18; k++) {
        const a = 2.4 * k + i,
          r = (18 - k) * (i % 2 ? 1.57 : 1);
        dab(
          x + r * Math.cos(a),
          y + r * Math.sin(a),
          r * 0.53 + 4,
          r * 0.31 + 3,
          a + 1.57,
          k > 14 ? '#8d3940' : ['#c1676b', '#efa69a', '#d77a7b', '#f9c2b8'][k % 4],
        );
      }
    }
    c.fillStyle = '#d7ae6f';
    for (const y of [128, 135, 264, 505, 576, 581, 722]) c.fillRect(0, y, 1536, 3);
  });
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

function porcelainVase(parent) {
  const gilt = new THREE.MeshStandardMaterial({ color: '#e5b268', metalness: 0.74, roughness: 0.31 });
  const china = new THREE.MeshPhysicalMaterial({
    map: roseGarland(),
    roughness: 0.32,
    clearcoat: 0.74,
    clearcoatRoughness: 0.16,
  });
  const shape = [
    [0, 0],
    [0.34, 0],
    [0.375, 0.016],
    [0.39, 0.045],
    [0.38, 0.076],
    [0.349, 0.092],
    [0.34, 0.122],
    [0.272, 0.147],
    [0.218, 0.19],
    [0.212, 0.224],
    [0.242, 0.26],
    [0.314, 0.286],
    [0.36, 0.311],
    [0.416, 0.351],
    [0.479, 0.418],
    [0.527, 0.494],
    [0.554, 0.58],
    [0.564, 0.672],
    [0.553, 0.768],
    [0.52, 0.853],
    [0.46, 0.94],
    [0.378, 1.012],
    [0.297, 1.07],
    [0.25, 1.12],
    [0.229, 1.179],
    [0.225, 1.24],
    [0.24, 1.33],
    [0.274, 1.403],
    [0.328, 1.47],
    [0.337, 1.502],
    [0.32, 1.512],
    [0.294, 1.494],
    [0.248, 1.425],
    [0.199, 1.33],
    [0.18, 1.24],
    [0, 1.23],
  ];
  const sides = 144;
  const body = turn(parent, china, shape, 0, 0, 0, sides).geometry;
  const { position, uv } = body.attributes;
  for (let i = 0; i < position.count; i++) {
    const h = position.getY(i);
    const flute = Math.max(0, Math.sin((Math.PI * (h - 0.27)) / 0.84));
    const f = 1 + 0.026 * flute * Math.cos(18 * tau * uv.getX(i));
    position.setXYZ(i, position.getX(i) * f, h, position.getZ(i) * f);
    uv.setY(i, h / 1.53);
  }
  body.computeVertexNormals();
  smoothPeriodicNormals(body, shape.length, sides + 1, shape.length, 1);
  for (const [height, radius, thickness] of [
    [0.044, 0.388, 0.016],
    [0.106, 0.346, 0.009],
    [0.224, 0.215, 0.014],
    [0.284, 0.31, 0.012],
    [1.12, 0.25, 0.009],
    [1.21, 0.229, 0.018],
    [1.475, 0.329, 0.009],
    [1.505, 0.331, 0.016],
  ]) {
    mesh(parent, new THREE.TorusGeometry(radius, thickness, 8, 72), gilt, 0, height).rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 44; i++) {
    const a = (tau * i) / 44;
    bead(parent, gilt, 0.348 * Math.sin(a), 0.097, 0.348 * Math.cos(a), 0.013);
  }
  for (const s of [-1, 1]) {
    const scroll = [
      [0.246, 1.366],
      [0.378, 1.41],
      [0.522, 1.4],
      [0.574, 1.307],
      [0.525, 1.18],
      [0.435, 1.08],
      [0.416, 0.983],
      [0.493, 0.945],
      [0.54, 0.993],
      [0.528, 1.039],
      [0.49, 1.044],
    ];
    wire(
      parent,
      gilt,
      scroll.map(([x, y]) => [s * x, y, 0]),
      0.024,
    );
    bead(parent, gilt, 0.49 * s, 1.044, 0, 0.038);
    bead(parent, gilt, 0.415 * s, 0.976, 0, 0.045, 0.062, 0.069);
  }
}

export function createGardenVase() {
  const group = new THREE.Group();
  group.name = 'quote-garden-flower-vase';
  group.userData.vasePick = true;
  porcelainVase(group);
  arrangeFlowers(group);
  batch(group);
  return {
    group,
    anchor: () => group.localToWorld(new THREE.Vector3(0, 2.28, 0)),
    place(viewWidth, portrait, detail) {
      // On narrow screens the foot fits between the rear edge and the crest.
      // On the wide desk leave space for both halves of the unfolded sheet.
      const compact = THREE.MathUtils.smoothstep(viewWidth, 13.5, 17.8);
      const scale = portrait ? THREE.MathUtils.clamp((viewWidth - 3.3) / 5.9, 0.4, 0.62) : 0.62 + 0.19 * compact;
      const x = portrait
        ? -Math.min(3.35, viewWidth * 0.47 - scale * 1.58)
        : -Math.min(6.12, viewWidth * 0.43 - scale * 1.57);
      const z = portrait ? -2.78 + 0.45 * detail : 3.35 - 0.74 * THREE.MathUtils.smoothstep(Math.abs(x), 5.65, 6.12);
      if (group.position.x === x && group.position.z === z && group.scale.x === scale) return false;
      group.position.set(x, 0.002, z);
      group.scale.setScalar(scale);
      group.updateMatrixWorld(true);
      return true;
    },
  };
}
