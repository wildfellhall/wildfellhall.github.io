import * as THREE from 'three';
import { batch, bead, group, mesh, paintedTexture, turn, wire } from './globe-workshop.js';

function nameplate(parent, m) {
  // Engrave into the same mottled alloy as the rails. A dark recess with a
  // fine rubbed lower edge keeps the inscription legible in raking light.
  function engrave(source, relief) {
    const plate = paintedTexture(1024, 190, (c, random) => {
      c.drawImage(source.image, 0, 0, 1024, 190);
      if (!relief) {
        c.fillStyle = '#f5cf8b66'; c.fillRect(0, 0, 1024, 190);
        const edge = c.createLinearGradient(0, 0, 0, 190);
        edge.addColorStop(0, '#281309da'); edge.addColorStop(.16, '#2b1b0e00');
        edge.addColorStop(.8, '#4c371700'); edge.addColorStop(1, '#2c150bb3');
        c.fillStyle = edge; c.fillRect(0, 0, 1024, 190);
      }
      c.font = '142px "Archive Pica", Georgia, serif'; c.textBaseline = 'middle'; c.textAlign = 'center';
      for (const [index, letter] of [...'PUPITRE'].entries()) {
        const x = 512 + (index - 3) * 112;
        c.fillStyle = relief ? '#ec4df2' : '#ffecb7'; c.fillText(letter, x + 1, 108);
        c.fillStyle = relief ? '#0bc51a' : '#28170e'; c.fillText(letter, x, 103);
      }
      for (const y of [14, 174]) c.fillRect(57, y, 910, 2);
      for (let i = 0; i < 3200; i++) {
        c.fillStyle = random() < .63 ? '#492c1221' : '#fff4c838';
        c.fillRect(random() * 1024, random() * 190, 1 + random() ** 8 * 122, .8);
      }
    });
    plate.colorSpace = source.colorSpace;
    return plate;
  }
  const plate = m.gilt.clone();
  plate.map = engrave(m.gilt.map, false);
  plate.bumpMap = plate.roughnessMap = plate.metalnessMap = engrave(m.gilt.bumpMap, true);
  plate.bumpScale = .003; plate.roughness = 1; plate.metalness = .62;
  function surface(u, v) {
    const a = u * (.638 - .053 * v ** 4), r = .802 - v * .021;
    return [r * Math.sin(a), -.989 + .094 * v, r * Math.cos(a)];
  }
  const plaque = new THREE.PlaneGeometry(1, 1, 64, 16);
  const { position, uv } = plaque.attributes;
  for (let i = 0; i < position.count; i++) position.setXYZ(i, ...surface(uv.getX(i) * 2 - 1, uv.getY(i) * 2 - 1));
  plaque.computeVertexNormals();
  mesh(parent, plaque, plate);
  for (const sign of [-1, 1]) {
    wire(parent, m.gilt, Array.from({ length: 25 }, (_, i) => surface(i / 12 - 1, sign)), .009);
    wire(parent, m.gilt, Array.from({ length: 13 }, (_, i) => surface(sign, i / 6 - 1)), .009);
    const screw = group(parent, ...surface(sign * .91, 0), sign * .58);
    bead(screw, m.brass, 0, 0, .002, .021, .021, .012);
    wire(screw, m.ebony, [[-.014, 0, .011], [0, 0, .014], [.014, 0, .011]], .003).rotation.z = sign * .83;
  }
}

export const FOOT = 1.255;

export function createPlinth(m) {
  const base = new THREE.Group();
  const foot = turn(base, m.walnut, [[0, -FOOT], [.777, -FOOT], [.805, -1.251],
    [.833, -1.24], [.857, -1.219], [.869, -1.191], [.866, -1.168], [.859, -1.153],
    [.838, -1.141], [.809, -1.134], [.798, -1.122], [.796, -1.107], [.8, -1.1],
    [.798, -1.082], [.762, -.885], [.755, -.863], [.758, -.842], [.777, -.828],
    [.802, -.818], [.822, -.802], [.829, -.779], [.828, -.76], [.812, -.739],
    [.786, -.725], [.712, -.707], [0, -.707]], 0, 0, 0, 112);
  // The lathe's default v is the index of the cut, which stretches the
  // grain on long faces and compresses it on the mouldings.
  const { uv, position } = foot.geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 4 * uv.getX(i) + .226, position.getY(i) * 2.3);
  for (const [h, radius, thickness, mat] of [
    [-1.238, .838, .008, m.brass], [-1.222, .86, .006, m.gilt], [-1.151, .855, .008, m.brass],
    [-1.119, .806, .007, m.ebony], [-1.1, .804, .009, m.gilt], [-.875, .765, .007, m.brass],
    [-.833, .781, .013, m.brass], [-.81, .815, .005, m.gilt], [-.751, .824, .006, m.brass],
    [-.727, .791, .017, m.gilt], [-.707, .757, .022, m.brass], [-.69, .735, .007, m.gilt],
  ]) {
    // Keep tarnish at a consistent scale on thin and thick bands. Hide
    // the discontinuity of each tube on the side embedded in the walnut.
    const rail = new THREE.TorusGeometry(radius, thickness, 12, 112);
    const coords = rail.attributes.uv;
    for (let i = 0; i < coords.count; i++) {
      const t = coords.getY(i);
      coords.setXY(i, coords.getX(i) * 7 + h * 7, h * 4 + (t > .5 ? t - 1 : t) * 22 * thickness);
    }
    mesh(base, rail, mat, 0, h, 0).rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 104; i++) {
    const a = i * Math.PI / 52;
    bead(base, m.brass, .81 * Math.sin(a), -.827, .81 * Math.cos(a), .017);
  }
  // Repeated acanthus sprays, with stems rising between opposing volutes.
  for (let i = 2; i <= 10; i++) {
    const spray = group(base, 0, -.988, 0, i * Math.PI / 6);
    const point = (x, y, depth = 0) => [x, y, Math.sqrt((.785 - y * .18) ** 2 - x * x) + depth];
    for (const s of [-1, 1]) {
      const tendril = [[0, -.084], [.046, -.023], [.123, .025], [.181, .01], [.185, -.043],
        [.143, -.059], [.128, -.028], [.149, -.015]];
      wire(spray, m.brass, tendril.map(([x, y]) => point(s * x, y)), .009);
      for (const [x, y, angle, len] of [[.031, .019, .42, .065], [.085, .051, .93, .061], [.077, -.044, 1.84, .044]]) {
        bead(spray, m.brass, ...point(s * x, y, .006), .018, len, .012).rotation.z = -s * angle;
      }
    }
    bead(spray, m.gilt, ...point(0, .013), .02, .072, .016);
    bead(spray, m.gilt, ...point(0, -.058, .006), .027);
  }
  nameplate(base, m);
  batch(base); base.name = 'pupitre-walnut-and-ormolu-foot';
  return base;
}
