import * as THREE from 'three';
import { batch, bead, box, group, mesh, turn } from './globe-workshop.js';
import { applyWoodCoordinates, continuousWood, ivoryMaps } from './wood-finish.js';
import { cornerRose, garland, pendant, shell } from './door-carving.js';
import { doorHardware } from './door-brass.js';

export const casingWidth = 6.5;
const leafHeight = 10.45;
const face = 0.227;

async function paintedTimber() {
  const [map, bumpMap, roughnessMap] = await ivoryMaps();
  const paint = (color, emissive) =>
    continuousWood(
      new THREE.MeshStandardMaterial({
        color,
        emissive,
        map,
        roughnessMap,
        bumpMap,
        roughness: 0.85,
        bumpScale: 0.011,
      }),
      13,
    );
  return {
    ivory: paint('#fffcf7', '#736e66'),
    field: paint('#f8f4eb', '#69645e'),
    fillet: paint('#e2d6c5', '#48443d'),
    reveal: new THREE.MeshStandardMaterial({ color: '#82715d', roughness: 0.96 }),
  };
}

function raisedPanel(parent, m, x, bottom, top, arched) {
  // The top pair have round heads above short shoulders. The lower pair
  // have clipped corners. Every projecting bead follows the same outline.
  function profile(inset) {
    const r = 0.899 - inset,
      b = bottom + inset,
      t = top - inset;
    const p = new THREE.Shape();
    p.moveTo(-r + 0.13, b);
    p.lineTo(r - 0.13, b);
    p.lineTo(r, b + 0.13);
    if (arched) {
      const spring = top - 0.79,
        radius = r - 0.109;
      p.lineTo(r, spring - 0.09);
      p.quadraticCurveTo(radius, spring - 0.085, radius, spring);
      p.absarc(0, spring, radius, 0, Math.PI, false);
      p.quadraticCurveTo(-radius, spring - 0.085, -r, spring - 0.09);
    } else {
      p.lineTo(r, t - 0.13);
      p.lineTo(r - 0.13, t);
      p.lineTo(-r + 0.13, t);
      p.lineTo(-r, t - 0.13);
    }
    p.lineTo(-r, b + 0.13);
    p.closePath();
    return p;
  }
  for (const [inset, z, bevel, finish] of [
    [0, 0.247, 0.021, m.fillet],
    [0.054, 0.286, 0.026, m.ivory],
    [0.101, 0.311, 0.013, m.fillet],
    [0.146, 0.331, 0.023, m.ivory],
    [0.208, 0.346, 0.047, m.field],
  ]) {
    const geometry = new THREE.ExtrudeGeometry(profile(inset), {
      depth: 0.021,
      bevelSize: bevel,
      bevelThickness: bevel * 0.64,
      bevelSegments: 3,
      curveSegments: 18,
    });
    mesh(parent, geometry, finish, x, 0, z - 0.021);
  }
  if (arched) pendant(parent, m, x, top - 0.935, 0.376);
  else {
    const centre = (bottom + top) / 2;
    const ring = mesh(parent, new THREE.TorusGeometry(0.279, 0.024, 7, 48), m.ivory, x, centre, 0.393);
    ring.scale.y = 1.32;
    cornerRose(parent, m, x, centre, 0.38);
  }
}

function casing(parent, m) {
  for (const side of [-1, 1]) {
    const x = side * (casingWidth / 2 - 0.254);
    // Fluted pilasters sit on stepped plinth blocks and terminate in
    // turned rosette blocks, set forward of both the wallpaper and rail.
    box(parent, m.field, 0.55, 10.86, 0.38, x, 5.43, 0.19, 0.028);
    for (const s of [-1, 1]) {
      box(parent, m.ivory, 0.082, 9.6, 0.131, x + s * 0.222, 5.65, 0.409, 0.039);
      box(parent, m.fillet, 0.028, 9.6, 0.045, x + s * 0.162, 5.65, 0.389, 0.014);
    }
    for (let k = -1; k <= 1; k++) {
      box(parent, m.ivory, 0.082, 9.22, 0.096, x + k * 0.101, 5.65, 0.391, 0.039);
    }
    for (const [y, w, h, depth] of [
      [0.415, 0.69, 0.83, 0.54],
      [0.075, 0.755, 0.15, 0.59],
      [0.826, 0.72, 0.133, 0.58],
      [0.938, 0.635, 0.105, 0.49],
      [10.33, 0.655, 0.144, 0.52],
      [10.72, 0.686, 0.64, 0.52],
    ])
      box(parent, m.ivory, w, h, depth, x, y, depth / 2, 0.025);
    mesh(parent, new THREE.TorusGeometry(0.252, 0.033, 9, 48), m.ivory, x, 10.72, 0.535);
    cornerRose(parent, m, x, 10.72, 0.542);
  }
  box(parent, m.field, 5.44, 0.69, 0.39, 0, 10.77, 0.195, 0.022);
  const frieze = group(parent, 0, 10.776, 0.396);
  frieze.scale.y = 0.68;
  garland(frieze, m, 0, 0, 2.11);
  for (const side of [-1, 1]) cornerRose(parent, m, 2.417 * side, 10.73, 0.397);
  for (const [y, w, h, depth, finish] of [
    [10.49, 5.54, 0.103, 0.475, m.ivory],
    [11.053, 6.72, 0.12, 0.548, m.ivory],
    [11.167, 6.734, 0.15, 0.44, m.fillet],
    [11.284, 6.83, 0.103, 0.583, m.ivory],
    [11.396, 6.98, 0.15, 0.688, m.field],
    [11.51, 7.122, 0.118, 0.756, m.ivory],
  ])
    box(parent, finish, w, h, depth, 0, y, depth / 2, 0.039);
  for (let i = -17; i <= 17; i++) box(parent, m.ivory, 0.104, 0.135, 0.09, i * 0.189, 11.174, 0.472, 0.009);
  shell(parent, m, 11.523, 0.547);
}

function hinges(parent, brass) {
  for (const y of [1.36, 5.24, 9.18]) {
    const x = -2.694;
    turn(
      parent,
      brass.body,
      [
        [0, -0.4],
        [0.049, -0.4],
        [0.049, 0.4],
        [0, 0.4],
      ],
      x,
      y,
      0.304,
      20,
    );
    for (const sign of [-1, 1]) {
      bead(parent, brass.edge, x, y + sign * 0.431, 0.304, 0.067);
      for (const h of [0.126, 0.358]) {
        const ring = mesh(parent, new THREE.TorusGeometry(0.05, 0.012, 6, 20), brass.recess, x, y + sign * h, 0.304);
        ring.rotation.x = Math.PI / 2;
      }
    }
  }
}

export async function createRoomDoor() {
  const door = new THREE.Group();
  door.name = 'carved-ivory-door';
  const m = await paintedTimber();
  const { parent: hardware, finishes: brass } = doorHardware();
  // A dark reveal around the moving leaf, a deep threshold, and separate
  // hinge knuckles keep the door distinct from the fixed surround.
  box(door, m.reveal, 5.54, leafHeight, 0.118, 0, leafHeight / 2, 0.073, 0.014);
  box(door, m.ivory, 5.34, leafHeight - 0.138, 0.16, 0, leafHeight / 2 + 0.021, face - 0.08, 0.019);
  box(door, m.fillet, 5.51, 0.064, 0.587, 0, 0.032, 0.285, 0.02);
  for (const x of [-1.036, 1.036]) {
    raisedPanel(door, m, x, 0.664, 4.094, false);
    raisedPanel(door, m, x, 5.28, 9.974, true);
  }
  for (const y of [4.365, 5.043]) box(door, m.ivory, 3.866, 0.068, 0.086, 0, y, face + 0.012, 0.03);
  garland(door, m, 4.71, face + 0.003, 1.682);
  casing(door, m);
  hinges(door, brass);
  batch(door);
  applyWoodCoordinates(door);
  // Run the painted fibres up the long stiles, including over their relief.
  for (const part of door.children) {
    const { woodPosition, woodNormal } = part.geometry.attributes;
    if (!woodPosition) continue;
    const grain = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
    woodPosition.applyMatrix4(grain);
    woodNormal.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(grain));
  }
  hardware.position.set(2.252, 4.716, face);
  door.add(hardware);
  door.traverse((part) => {
    if (part.isMesh) part.castShadow = part.receiveShadow = false;
  });
  return {
    group: door,
    // Bind the room reflection explicitly so the polished and patinated
    // areas can each use their own intensity. The hinges share these metals.
    setEnvironment(texture) {
      for (const metal of [brass.body, brass.edge, brass.recess]) metal.envMap = texture;
    },
  };
}
