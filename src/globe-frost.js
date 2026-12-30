import * as THREE from 'three';

// Grow a tile of ice in branching fans. Each grain has a preferred growth
// direction, with smaller needles branching off the two sides of its spine.
// Red holds the mass of the crystal, green the thin faces that catch light.
export function frostCrystals(random) {
  const size = 1024, margin = 192;
  const field = document.createElement('canvas');
  field.width = field.height = size + 2 * margin;
  const c = field.getContext('2d');
  c.translate(margin, margin);
  c.lineCap = 'round';
  c.globalCompositeOperation = 'lighter';

  function spray(x, y, angle, length) {
    const bend = (random() - .5) * 1.07, count = Math.ceil(length * .205);
    const step = length / count;
    const blades = new Path2D(), ribs = new Path2D(), spines = new Path2D();
    spines.moveTo(x, y);
    for (let i = 0; i < count; i++) {
      const f = i / count, a = angle + bend * f;
      x += step * Math.cos(a); y += step * Math.sin(a);
      spines.lineTo(x, y);
      for (const side of [-1, 1]) {
        const heading = a + side * (.76 + .21 * random());
        const dx = Math.cos(heading), dy = Math.sin(heading);
        const reach = (.15 + random() * .16) * length * Math.sin((.13 + f * .87) * Math.PI) ** .7;
        const width = Math.min(reach * .13, 1.24);
        const endX = x + dx * reach, endY = y + dy * reach;
        blades.moveTo(x, y);
        blades.lineTo(x + dx * reach * .46 - dy * width, y + dy * reach * .46 + dx * width);
        blades.lineTo(endX, endY);
        blades.lineTo(x + dx * reach * .3 + dy * width, y + dy * reach * .3 - dx * width);
        blades.closePath();
        ribs.moveTo(x, y); ribs.lineTo(endX, endY);
        for (let j = 3; j < reach - 1; j += 2.4) {
          const tip = (reach - j) * (.16 + random() * .34);
          ribs.moveTo(x + dx * j, y + dy * j);
          ribs.lineTo(x + dx * j + Math.cos(a) * tip, y + dy * j + Math.sin(a) * tip);
        }
      }
    }
    c.fillStyle = '#de3500ad'; c.fill(blades);
    c.lineWidth = .59 + random() * .38; c.strokeStyle = '#6be000b6'; c.stroke(ribs);
    c.lineWidth = Math.min(length / 46, 2.4); c.strokeStyle = '#ffd60094'; c.stroke(spines);
  }

  for (let i = 0; i < 205; i++) {
    const x = random() * size, y = random() * size, a = random() * Math.PI * 2;
    const length = 26 + 131 * random() ** 2;
    const count = 2 + Math.floor(random() * 5);
    for (let j = 0; j < count; j++) {
      spray(x, y, a + (j - count / 2) * (.41 + .28 * random()), length * (.42 + .64 * random()));
    }
  }
  // Fold the overhang onto the opposite edges before mipmapping. This
  // keeps even the long branches intact as the pattern wraps the bowl.
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  const ctx = tile.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'lighter';
  for (const x of [-size, 0, size]) for (const y of [-size, 0, size]) {
    ctx.drawImage(field, x - margin, y - margin);
  }
  const map = new THREE.CanvasTexture(tile);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}
