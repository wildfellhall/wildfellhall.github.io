import * as THREE from 'three';
import { batch, box, group, mesh, paintedTexture } from './globe-workshop.js';
import { createArmchair } from './armchair.js';
import { casingWidth, createRoomDoor } from './room-door.js';
import { createCasement } from './room-window.js';

function wallpaper() {
  const map = paintedTexture(512, 512, (c, random) => {
    c.fillStyle = '#f3d9d9';
    c.fillRect(0, 0, 512, 512);
    // Paired pinstripes and a half-drop repeat of small rose bouquets.
    for (let x = 0; x < 512; x += 256) {
      c.fillStyle = '#fff7eb45';
      c.fillRect(x - 3, 0, 6, 512);
      c.fillStyle = '#b765702a';
      c.fillRect(x + 5, 0, 1, 512);
      for (let y = 0; y < 512; y += 16) c.fillRect(x + 12, y, 3, 5);
    }
    for (const [x, y, sign] of [
      [128, 128, 1],
      [384, 384, -1],
    ]) {
      c.save();
      c.translate(x, y);
      c.scale(sign, 1);
      c.globalAlpha = 0.53;
      c.strokeStyle = '#8d8154';
      c.lineWidth = 1.7;
      c.beginPath();
      c.moveTo(-21, 67);
      c.bezierCurveTo(30, 39, -27, 8, 41, -40);
      c.moveTo(0, 25);
      c.quadraticCurveTo(-41, 13, -50, -11);
      c.stroke();
      for (const [u, v, a] of [
        [-31, 15, -1.2],
        [-16, 28, -0.91],
        [19, 33, 1.12],
        [27, 12, 0.97],
        [46, -14, 1.15],
        [-41, -16, -0.6],
        [-20, -21, -0.85],
        [13, -32, 0.36],
        [-21, 52, -1.3],
      ]) {
        c.save();
        c.translate(u, v);
        c.rotate(a);
        c.fillStyle = '#939362';
        c.beginPath();
        c.moveTo(0, -21);
        c.quadraticCurveTo(17, -3, 0, 18);
        c.quadraticCurveTo(-16, -2, 0, -21);
        c.fill();
        c.beginPath();
        c.moveTo(0, -13);
        c.lineTo(0, 16);
        c.strokeStyle = '#e5d9b7';
        c.stroke();
        c.restore();
      }
      for (const [u, v, scale] of [
        [-50, -15, 0.39],
        [43, -41, 0.45],
        [-6, -8, 1],
      ]) {
        c.save();
        c.translate(u, v);
        c.scale(scale, scale);
        for (let i = 0; i < 18; i++) {
          const r = 28 - i * 1.4;
          c.rotate(2.37);
          c.fillStyle = ['#ac4f62', '#c45e77', '#e48d94', '#df8e87'][i % 4];
          c.beginPath();
          c.ellipse(0, r * 0.61, r * 0.78, r * 0.51, 0.22, 0, Math.PI * 2);
          c.fill();
          c.strokeStyle = '#fff7e7';
          c.stroke();
        }
        c.restore();
      }
      c.restore();
    }
    for (let i = 0; i < 35000; i++) {
      c.fillStyle = random() < 0.5 ? '#714c4012' : '#fff4dc29';
      c.fillRect(random() * 512, random() * 512, 1, 2);
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.96, vertexColors: true });
}

const width = 24,
  depth = 20.2,
  height = 13.6;
const sill = 3.37, windowScaleX = 1.22, windowScaleY = 1.14;

function parquet() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1536;
  const c = canvas.getContext('2d');
  let seed = 1847;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Each parquet block is quarter-turned relative to its neighbours.
  // Keep the stain, figured grain and pores inside each strip of oak.
  const block = 384,
    strip = block / 4;
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 4; col++) {
      c.save();
      c.translate((col + 0.5) * block, (row + 0.5) * block);
      if ((row + col) % 2) c.rotate(Math.PI / 2);
      c.translate(-block / 2, -block / 2);
      for (let i = 0; i < 4; i++) {
        c.save();
        c.translate(0, strip * i);
        c.beginPath();
        c.rect(0, 0, block, strip);
        c.clip();
        const tone = 174 + random() * 29;
        c.fillStyle = `rgb(${tone + 21} ${tone - 15} ${tone - 55})`;
        c.fillRect(0, 0, block, strip);
        const knot = random() * block,
          centre = random() * strip,
          depth = random() * 10;
        for (let j = 0; j < 150; j++) {
          const y = random() * strip;
          c.strokeStyle = random() < 0.5 ? '#fff1c22b' : '#66321522';
          c.lineWidth = random() * 1.5 + 0.4;
          c.beginPath();
          for (let x = 0; x <= block; x += 8) {
            const bend = depth * Math.exp(-(((x - knot) / 85) ** 2 + ((y - centre) / 24) ** 2));
            c.lineTo(x, y + bend + 2 * Math.sin(x / 66 + y * 0.04) + random() * 0.8);
          }
          c.stroke();
        }
        for (let j = 0; j < 550; j++) {
          c.fillStyle = '#48200728';
          c.fillRect(random() * block, random() * strip, 1 + 6 * random(), 0.8);
        }
        c.lineWidth = 3;
        c.strokeStyle = '#452515a1';
        c.strokeRect(0, 0, block, strip);
        c.lineWidth = 1.5;
        c.strokeStyle = '#fff1bb83';
        c.strokeRect(2.25, 2.25, block - 4.5, strip - 4.5);
        c.restore();
      }
      c.restore();
    }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  // Keep the same four-unit parquet blocks and centre seam when the
  // floor is cut to the footprint of the room.
  map.repeat.set(width / 16, depth / 16);
  map.offset.set(0.5 - width / 32, 0.5 - depth / 32);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({
      map,
      bumpMap: map,
      bumpScale: 0.024,
      roughness: 0.65,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  return floor;
}

function panelledWall(wall, width, m, hasWindow) {
  const hasDoor = wall.name === 'front';
  const paper = new THREE.PlaneGeometry(width, height, hasWindow || hasDoor ? 128 : 64, 48);
  const shades = [],
    position = paper.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i) + height / 2;
    const corner = Math.exp(-(width / 2 - Math.abs(x)) * 0.85);
    let shade = (hasWindow ? 0.83 : 0.8) - 0.24 * corner;
    if (hasWindow) {
      // Keep the bounce and curtain shadows in the window's coordinates
      // so they follow the taller arch while the sill rests on the rail.
      const dx = Math.abs(x) / windowScaleX;
      const localY = (y - sill) / windowScaleY;
      const bounce = Math.exp(-(dx ** 2 + ((localY - 3.2) * windowScaleY) ** 2) / 21);
      const curtains = Math.exp(-(((dx - 2.92) / 0.64) ** 2 + ((localY - 3.2) / 4.12) ** 6));
      const pelmet = Math.exp(-(((localY - 6.8) / 0.57) ** 2 + (dx / 3.41) ** 8));
      shade += 0.36 * bounce - 0.28 * curtains - 0.19 * pelmet;
    } else if (hasDoor) {
      // Diffuse occlusion where the projecting casing meets the wallpaper.
      const dx = Math.max(0, Math.abs(x) - casingWidth / 2);
      const dy = Math.max(0, y - 11.57);
      shade -= 0.27 * Math.exp(-4.5 * Math.hypot(dx, dy));
    }
    shades.push(shade, shade, shade);
  }
  paper.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  const uv = paper.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * width) / 4.4, (uv.getY(i) * height) / 4.4);
  mesh(wall, paper, m.paper, 0, height / 2, 0);
  for (const [y, h, d, finish] of [
    [height - 0.45, 0.13, 0.13, m.trim],
    [height - 0.31, 0.2, 0.21, m.cream],
    [height - 0.19, 0.045, 0.27, m.gold],
    [height - 0.08, 0.18, 0.36, m.cream],
  ])
    box(wall, finish, width, h, d, 0, y, d / 2, Math.min(h * 0.42, 0.038));

  // Terminate the chair rail and skirting at each jamb.
  if (hasDoor) {
    const span = (width - casingWidth) / 2;
    for (const side of [-1, 1]) wainscot(group(wall, side * (width - span) / 2, 0, 0), span, m);
  } else {
    wainscot(wall, width, m);
  }
}

function wainscot(wall, width, m) {
  // A recessed field between the stiles, followed by the built-up skirting
  // and the curved top of the chair rail. Heights are measured from the oak.
  box(wall, m.panel, width, 3.18, 0.07, 0, 1.59, 0.043);
  for (const [y, h, d, finish] of [
    [0.22, 0.44, 0.21, m.cream],
    [0.12, 0.2, 0.29, m.trim],
    [0.41, 0.09, 0.26, m.cream],
    [0.5, 0.09, 0.19, m.trim],
    [2.95, 0.24, 0.16, m.cream],
    [3.08, 0.07, 0.22, m.trim],
    [3.15, 0.038, 0.25, m.gold],
    [3.22, 0.118, 0.31, m.cream],
  ])
    box(wall, finish, width, h, d, 0, y, d / 2, Math.min(h * 0.42, 0.038));
  const panels = Math.round(width / 2.43),
    step = width / panels;
  for (let i = 0; i < panels; i++) {
    const x = (i + 0.5) * step - width / 2;
    box(wall, m.cream, 0.16, 2.48, 0.14, x - step / 2, 1.67, 0.075, 0.014);
    for (const side of [-1, 1]) {
      box(wall, m.trim, 0.066, 1.99, 0.09, x + side * (step / 2 - 0.245), 1.68, 0.096, 0.028);
      box(wall, m.trim, step - 0.43, 0.066, 0.09, x, 1.68 + side * 0.981, 0.096, 0.028);
    }
  }
}

export async function createWritingRoom(floorY) {
  const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
  const m = {
    paper: wallpaper(),
    panel: material('#d3c5b4'),
    cream: material('#f4e9d9'),
    trim: material('#e4d6c0'),
    gold: new THREE.MeshStandardMaterial({ color: '#b99458', roughness: 0.45, metalness: 0.66 }),
  };
  const room = new THREE.Group();
  // Keep the four elevations separate. Only the wall between the eye
  // and the desk (sometimes two walls at a corner) should be cut away.
  function wall(name, width, x, z, angle) {
    const face = group(room, x, 0, z, angle);
    face.name = name;
    panelledWall(face, width, m, name === 'back');
    box(face, m.cream, width, height, 0.16, 0, height / 2, -0.09, 0.018);
    for (const side of [-1, 1]) {
      box(face, m.cream, 0.17, height, 0.16, side * (width / 2 - 0.085), height / 2, 0.072, 0.024);
      box(face, m.trim, 0.064, height, 0.07, side * (width / 2 - 0.17), height / 2, 0.163, 0.018);
    }
    return face;
  }
  room.add(parquet());
  // Finish the visible cut edges like the mouldings of a doll's house.
  box(room, m.cream, width + 0.12, 0.19, depth + 0.12, 0, -0.102, 0, 0.043);
  box(room, m.gold, width + 0.13, 0.041, depth + 0.13, 0, -0.19, 0, 0.018);
  box(room, m.trim, width + 0.2, 0.14, depth + 0.2, 0, -0.268, 0, 0.038);
  const back = wall('back', width, 0, -depth / 2, 0);
  const front = wall('front', width, 0, depth / 2, Math.PI);
  const left = wall('left', depth, -width / 2, 0, Math.PI / 2);
  const right = wall('right', depth, width / 2, 0, -Math.PI / 2);
  // A little indirect light returned from the oak warms the plaster.
  // Its narrow stepped border meets the cornice at low viewing angles.
  const ceiling = group(room, 0, height, 0);
  const plaster = new THREE.MeshStandardMaterial({ color: '#f6ecdc', emissive: '#67574b', roughness: 0.94 });
  mesh(ceiling, new THREE.PlaneGeometry(width, depth), plaster).rotation.x = Math.PI / 2;
  for (const inset of [0.64, 0.79]) {
    for (const side of [-1, 1]) {
      box(ceiling, plaster, width - inset * 2, 0.1, 0.074, 0, -0.014, side * (depth / 2 - inset), 0.035);
      box(ceiling, plaster, 0.074, 0.1, depth - inset * 2, side * (width / 2 - inset), -0.014, 0, 0.035);
    }
  }
  // The wall's local origin is on the centreline of the desk and plaque.
  const casement = group(back, 0, sill, 0);
  casement.scale.set(windowScaleX, windowScaleY, 1);
  const [lightWindow, door, chair] = await Promise.all([createCasement(casement, m), createRoomDoor(), createArmchair()]);
  // Slip the rolls beneath the rear overhang, just shy of the apron.
  chair.position.set(0, 0, -5.57);
  room.add(chair);
  door.group.position.copy(front.position);
  door.group.rotation.copy(front.rotation);
  // batch bakes each wall's placement into the combined geometry.
  for (const face of [back, front, left, right, ceiling]) {
    batch(face);
    face.position.set(0, 0, 0);
    face.rotation.set(0, 0, 0);
    for (const part of face.children) part.castShadow = part.receiveShadow = false;
  }
  // The door is already batched in its own wood-grain coordinates.
  front.add(door.group);
  // Light through the window falls across the actual objects. The blurred
  // glazing bars break up the sunlight without a second set of shadow maps.
  const intensity = 270;
  const light = new THREE.SpotLight('#fff4da', intensity, 24, 0.41, 0.66, 2);
  light.position.set(casement.position.x, sill + 6.5 * windowScaleY, -9.9);
  light.target.position.set(2.15, -floorY, -0.35);
  light.map = paintedTexture(256, 256, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 256, 256);
    c.filter = 'blur(6px)';
    c.fillStyle = '#fff';
    for (let x = 0; x < 4; x++)
      for (let y = 0; y < 3; y++) {
        c.fillRect(43 + x * 44, 67 + y * 44, 38, 38);
      }
  });
  room.add(light, light.target);
  room.position.y = floorY;
  room.name = 'writing-room';
  return {
    group: room,
    setEnvironment: door.setEnvironment,
    cutaway(eye) {
      ceiling.visible = eye.y < floorY + height - 0.1;
      back.visible = eye.z > -depth / 2 + 1.4;
      front.visible = eye.z < depth / 2 - 0.95;
      left.visible = eye.x > -width / 2 + 0.4;
      right.visible = eye.x < width / 2 - 0.4;
    },
    setLight(amount) {
      lightWindow(amount);
      light.intensity = intensity * (1 - amount);
    },
  };
}
