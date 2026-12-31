import * as THREE from 'three';
import { journal, quill, drawerFronts } from './globe-writing.js';
import { winterLandscape, bindingPaint, bindVolume, tooledLeather, roseSilk, porcelainPaint } from './globe-paint.js';
import { dusting, miniatureFirs, snowBed } from './globe-winter.js';
import { batch, bead, box, group, mesh, paintedTexture, randomSequence, turn, wire } from './globe-workshop.js';

const tau = 2 * Math.PI;

function windowAndDrapes(room, m) {
  const frame = group(room, 0, 0, -.43);
  const shape = new THREE.Shape();
  shape.moveTo(-.328, -.56); shape.lineTo(-.328, .365);
  shape.absarc(0, .365, .328, Math.PI, 0, true); shape.lineTo(.328, -.56);
  const pane = new THREE.ShapeGeometry(shape, 32);
  const { position, uv } = pane.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, .5 + position.getX(i) / .656, (position.getY(i) + .56) / 1.254);
  mesh(frame, pane, new THREE.MeshBasicMaterial({ map: winterLandscape(), color: new THREE.Color(1.24, 1.38, 1.56) }));
  for (const [r, depth, finish, z] of [[.335, .038, m.ivory, .003], [.36, .011, m.brass, .025], [.313, .009, m.gilt, .029]]) {
    mesh(frame, new THREE.TorusGeometry(r, depth, 10, 50, Math.PI), finish, 0, .365, z);
  }
  dusting(frame, m.snow, -.009, .365, 0, .31, .052, .041, u => Math.sqrt(.369 ** 2 - (.31 * u) ** 2));
  for (const x of [-.108, .108]) box(frame, m.ivory, .018, .93, .028, x, -.1, .016, .004);
  for (const y of [-.31, .035, .365]) box(frame, m.ivory, .66, .024, .033, 0, y, .018, .005);
  for (let i = -2; i <= 2; i++) {
    const a = i * Math.PI / 6;
    box(frame, m.brass, .013, .32, .017, .16 * Math.sin(a), .365 + .16 * Math.cos(a), .019).rotation.z = -a;
  }
  bead(frame, m.gilt, 0, .365, .038, .046, .046, .019);
  box(frame, m.ivory, .73, .215, .045, 0, -.461, .033);
  box(frame, m.enamel, .72, .046, .13, 0, -.35, .035, .009);
  for (const x of [-.218, 0, .218]) {
    box(frame, m.recess, .196, .148, .029, x, -.463, .056, .005);
    box(frame, m.ivory, .179, .128, .026, x, -.463, .064, .009);
  }

  for (const side of [-1, 1]) {
    // Pull the pleats into a gathered waist, then let the hem flare out.
    function fold(u, v) {
      const gather = Math.abs(v - .61) ** .76;
      const width = .057 + gather * .25;
      return [side * (.32 - u * width - .011 * Math.sin(v * 6)),
        .55 + .118 * u - v * (1.08 + .09 * u) + .009 * Math.cos(21 * u),
        .079 + (.009 + .026 * gather) * Math.sin(u * 26) + .05 * Math.sin(v * 4)];
    }
    const cloth = new THREE.PlaneGeometry(1, 1, 40, 30);
    for (let i = 0; i < cloth.attributes.position.count; i++) {
      const { uv } = cloth.attributes;
      cloth.attributes.position.setXYZ(i, ...fold(uv.getX(i), 1 - uv.getY(i)));
    }
    cloth.computeVertexNormals(); mesh(frame, cloth, m.brocade);
    wire(frame, m.gilt, Array.from({ length: 22 }, (_, i) => fold(1, i / 21)), .005);
    wire(frame, m.brass, [[side * .34, -.10, .125], [side * .29, -.06, .15], [side * .247, -.071, .14],
      [side * .225, -.17, .145]], .011);
    bead(frame, m.gilt, side * .225, -.183, .145, .021, .035, .021);
  }
}

function bookcases(room, m, random) {
  const bindings = bindingPaint(m);
  const pages = m.matte('#987855', { roughness: .72 });
  for (const side of [-1, 1]) {
    const shelf = group(room, side * .503, -.56, -.25, -side * .62);
    box(shelf, m.recess, .38, .978, .038, 0, .489, -.086);
    for (const x of [-.184, .184]) {
      box(shelf, m.ivory, .034, .976, .21, x, .488, 0, .004);
      box(shelf, m.brass, .009, .934, .013, x, .487, .108, .004);
      for (const y of [.07, .926]) box(shelf, m.enamel, .052, .045, .23, x, y, 0, .008);
    }
    for (let row = 0; row < 4; row++) {
      const y = .032 + row * .227;
      box(shelf, m.enamel, .36, .024, .206, 0, y, .002, .004);
      const count = 5 + Math.floor(random() * 3);
      const widths = Array.from({ length: count }, () => .66 + random() * .65);
      const total = widths.reduce((sum, width) => sum + width);
      let cursor = -.167;
      for (const [i, width] of widths.entries()) {
        const w = .334 * width / total, h = .128 + random() * .067;
        const book = group(shelf, cursor + w / 2, y + .012, .012 + random() * .018, (random() - .5) * .055);
        book.rotation.z = (random() - .5) * .048;
        box(book, m.ebony, w - .001, h, .129, 0, h * .5, 0, .004);
        box(book, pages, w * .75, .005, .111, 0, h - .002, 0, .002);
        const spine = new THREE.PlaneGeometry(1, 1, 6, 21);
        const color = (i * 3 + row * 2 + (side > 0 ? 1 : 0) + Math.floor(random() * 2)) % 8;
        bindVolume(spine, w - .001, h, color);
        mesh(book, spine, bindings);
        cursor += w;
      }
    }
    for (const [y, width, finish] of [[.952, .412, m.enamel], [.977, .435, m.brass], [.998, .446, m.ivory]]) {
      box(shelf, finish, width, .03, .247, 0, y, 0, .009);
    }
    dusting(shelf, m.snow, -.015 * side, 1.012, .064, .218, .044, .069);
    dusting(shelf, m.snow, .058 * side, 1.011, -.048, .173, .029, .079);
    // A broken pediment with an ormolu rosette above the bindings.
    wire(shelf, m.enamel, [[-.186, 1, 0], [-.086, 1.027, 0], [0, 1.08, 0], [.086, 1.027, 0], [.186, 1, 0]], .021);
    bead(shelf, m.brass, 0, 1.048, .02, .039, .044, .018);
    for (const x of [-.16, .16]) bead(shelf, m.gilt, x, 1.038, 0, .023, .035, .023);
  }
}

function writingDesk(room, m) {
  const desk = group(room, -.088, -.556, .057, -.18);
  for (const x of [-.335, .335]) for (const z of [-.135, .135]) {
    turn(desk, m.ivory, [[.017, 0], [.025, .017], [.013, .053], [.023, .202], [.035, .239],
      [.025, .258], [.036, .296], [.036, .36]], x, 0, z, 16);
    for (const y of [.03, .265]) bead(desk, m.brass, x, y, z, .024, .014, .024);
  }
  box(desk, m.ivory, .777, .123, .346, 0, .356, 0, .011);
  drawerFronts(desk, m);
  box(desk, m.brass, .817, .013, .406, 0, .416, 0, .006);
  box(desk, m.enamel, .842, .045, .422, 0, .441, 0, .012);
  box(desk, m.brass, .741, .003, .342, 0, .464, 0, .001);
  box(desk, tooledLeather(m), .724, .004, .325, 0, .465, 0, .002);
  journal(desk, m);
  dusting(desk, m.snow, -.336, .464, .17, .086, .016, .048);
  dusting(desk, m.snow, .384, .464, -.06, .038, .018, .123);
  const ink = group(desk, .253, .466, -.081);
  turn(ink, m.ebony, [[.029, 0], [.042, .014], [.037, .047], [.018, .056], [.021, .067]]);
  bead(ink, m.brass, 0, .063, 0, .026, .008, .026);
  quill(ink, m);

  const cup = group(desk, .226, .47, .081);
  const porcelain = porcelainPaint(m);
  turn(cup, m.matte('#faf0e4', { roughness: .2 }), [[0, 0], [.052, 0], [.071, .014], [.066, .015], [0, .006]]);
  turn(cup, porcelain, [[.027, .005], [.025, .013], [.039, .029], [.044, .066], [.04, .066], [.038, .043]]);
  wire(cup, m.gilt, [[.039, .055, 0], [.071, .057, 0], [.065, .032, 0], [.033, .02, 0]], .005);
  bead(cup, m.ivory, 0, .058, 0, .04, .002, .04);
  mesh(cup, new THREE.TorusGeometry(.042, .002, 6, 24), m.gilt, 0, .066, 0).rotation.x = Math.PI / 2;

  const lamp = group(desk, -.285, .466, -.026);
  turn(lamp, m.brass, [[.073, 0], [.076, .014], [.059, .024], [.052, .032], [.024, .043], [.014, .09],
    [.031, .121], [.013, .15], [.011, .239], [.035, .264], [.026, .284]]);
  const shade = new THREE.CylinderGeometry(.076, .148, .165, 80, 5, true);
  const p = shade.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const pleat = i % 81 % 2 ? .947 : 1;
    p.setXYZ(i, p.getX(i) * pleat, p.getY(i), p.getZ(i) * pleat);
  }
  shade.computeVertexNormals();
  // Warm light falls off towards the stitched edges of the pleated silk.
  const silk = paintedTexture(512, 128, (c, random) => {
    const light = c.createLinearGradient(0, 0, 0, 128);
    for (const [pos, tint] of [[0, '#ab652e'], [.17, '#e59947'], [.59, '#fff4bc'], [.91, '#ffc571'], [1, '#ac6937']]) {
      light.addColorStop(pos, tint);
    }
    c.fillStyle = light; c.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 512; i++) {
      c.fillStyle = 'rgba(98,37,5,' + (.082 + .075 * Math.cos(i * tau * 40 / 512) + random() * .043) + ')';
      c.fillRect(i, 0, 1, 128);
    }
  });
  mesh(lamp, shade, m.matte('#e3bc96', { map: silk, emissiveMap: silk, emissive: '#ffda9f',
    emissiveIntensity: 1.39, side: THREE.DoubleSide }), 0, .313, 0);
  bead(lamp, new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.3, .83) }), 0, .31, 0, .047, .061, .047);
  for (const [y, r] of [[.23, .146], [.395, .075]]) {
    mesh(lamp, new THREE.TorusGeometry(r, .007, 8, 48), m.brass, 0, y, 0).rotation.x = Math.PI / 2;
  }
  bead(lamp, m.gilt, 0, .409, 0, .021, .026, .021);
  for (let i = 0; i < 13; i++) bead(lamp, m.brass, .086, .227 - i * .009, .032, .005);
  bead(lamp, m.gilt, .086, .113, .032, .011, .017, .011);
}

function chair(room, m) {
  const chair = group(room, .397, -.559, .321, -.84);
  for (const x of [-.103, .103]) for (const z of [-.091, .091]) {
    turn(chair, m.ivory, [[.014, 0], [.021, .016], [.012, .052], [.019, .174], [.027, .214]], x, 0, z, 12);
  }
  box(chair, m.ivory, .311, .046, .28, 0, .212, 0, .021);
  // Round the stitched cushion into a very soft rectangle. The cord sits
  // right on the seam of the two halves, including at the curved corners.
  const puff = new THREE.SphereGeometry(1, 40, 20);
  const oval = v => Math.sign(v) * Math.abs(v) ** .46;
  const p = puff.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = oval(p.getX(i)), z = oval(p.getZ(i)), y = p.getY(i);
    p.setXYZ(i, .159*x, .039 * oval(y) + .009 * y, .149*z);
    puff.attributes.uv.setXY(i, .5 + x * .49, .5 - z * .49);
  }
  puff.computeVertexNormals();
  mesh(chair, puff, m.brocade, 0, .262, .004);
  wire(chair, m.velvet, Array.from({ length: 36 }, (_, i) => {
    const a = i * tau / 36;
    return [.159 * oval(Math.cos(a)), .263, .004 + .149 * oval(Math.sin(a))];
  }), .004, true);
  for (const side of [-1, 1]) {
    wire(chair, m.enamel, [[side * .106, .202, -.092], [side * .122, .38, -.14],
      [side * .113, .514, -.172]], .018);
    wire(chair, m.ivory, [[side * .132, .277, .092], [side * .161, .37, .095],
      [side * .159, .388, -.018], [side * .126, .401, -.148]], .015);
    bead(chair, m.rose, side * .157, .398, -.012, .024, .019, .095);
  }
  const back = group(chair, 0, .503, -.157); back.rotation.x = -.145;
  bead(back, m.enamel, 0, 0, 0, .192, .236, .043);
  const buttons = [[0, 0], [-.072, .078], [.072, .078], [-.072, -.078], [.072, -.078]];
  const pad = new THREE.SphereGeometry(1, 52, 40);
  const front = pad.attributes.position;
  for (let i = 0; i < front.count; i++) {
    const x = .164 * front.getX(i), y = .208 * front.getY(i);
    let z = .062 * front.getZ(i);
    if (z > 0) for (const [cx, cy] of buttons) {
      const dx = x - cx, dy = y - cy;
      const dart = Math.abs(Math.abs(dx) - Math.abs(dy));
      z -= .019 * Math.exp(-(dx * dx + dy * dy) * 960) * (1 + .67 * Math.exp(-dart * 144));
    }
    front.setXYZ(i, x, y, z);
    pad.attributes.uv.setXY(i, .5 + x * 2.65, .5 + y * 1.45);
  }
  pad.computeVertexNormals();
  mesh(back, pad, m.brocade, 0, 0, .025);
  for (const [r, depth, trim] of [[.177, .008, m.gilt], [.164, .006, m.velvet]]) {
    const piping = mesh(back, new THREE.TorusGeometry(r, depth, 8, 48), trim, 0, 0, .023);
    piping.scale.y = 1.25;
  }
  for (const [x, y] of buttons) bead(back, m.velvet, x, y, y ? .046 : .058, .012, .012, .009);
  bead(back, m.brass, 0, .22, .009, .039, .032, .021);
}

function floor(room, m) {
  snowBed(room, m);
  const rug = paintedTexture(512, 512, (c, grain) => {
    c.save();
    c.translate(256, 256); c.fillStyle = '#df819d'; c.fillRect(-256, -256, 512, 512);
    for (const r of [13, 37, 41, 118, 128, 185, 191, 234, 241, 250]) {
      c.strokeStyle = '#f3ca8e'; c.lineWidth = r === 185 ? 5 : 2;
      c.beginPath(); c.arc(0, 0, r, 0, tau); c.stroke();
    }
    for (let i = 0; i < 36; i++) {
      c.rotate(tau / 36);
      for (const side of [-1, 1]) {
        c.fillStyle = '#fff0d4'; c.beginPath(); c.ellipse(208, side * 8, 13, 5, side * .47, 0, tau); c.fill();
        c.fillStyle = '#a35271'; c.beginPath(); c.ellipse(158, side * 6, 22, 6, side * .4, 0, tau); c.fill();
      }
      c.beginPath(); c.arc(221, 0, 7, 0, tau); c.fillStyle = '#ffd1c3'; c.fill();
    }
    c.restore();
    for (let i = 0; i < 44000; i++) {
      c.fillStyle = grain() < .5 ? '#3d162751' : '#f9d4bb45';
      c.fillRect(grain() * 512, grain() * 512, 1, 2);
    }
    // Diffuse contact shadows in the pile of the rug. Its UVs are in the
    // same x/z plane as the turned legs and the circular plinth.
    function contact(x, z, w, d, strength) {
      c.save(); c.translate(256 + x * 414, 256 + z * 414); c.scale(w * 414, d * 414);
      const shadow = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      shadow.addColorStop(0, '#190e14'); shadow.addColorStop(.6, '#250e1685'); shadow.addColorStop(1, '#260e1700');
      c.globalAlpha = strength; c.fillStyle = shadow; c.fillRect(-1, -1, 2, 2); c.restore();
    }
    contact(-.085, -.07, .63, .51, .84); contact(.38, .29, .27, .24, .83);
    for (const side of [-1, 1]) contact(side * .51, -.21, .41, .45, .88);
    for (const leg of [.335, -.335]) for (const depth of [.135, -.135]) {
      contact(-.088 + leg * .984 - depth * .179, .057 + leg * .179 + depth * .984, .084, .067, .86);
    }
    contact(-.328, .36, .23, .18, .77);
  });
  mesh(room, new THREE.CircleGeometry(.619, 80), m.matte('#fff5ec', { map: rug }), 0, -.546, 0).rotation.x = -Math.PI / 2;
  dusting(room, m.snow, -.37, -.544, .221, .137, .047, .118);
  dusting(room, m.snow, .43, -.54, .268, .101, .052, .152);
}

function winterSprigs(room, m, random) {
  const leaves = [m.matte('#253d29'), m.matte('#456544'), m.matte('#617d58')];
  const berries = m.matte('#b2202d', { roughness: .25 });
  for (const sign of [-1, 1]) {
    const branch = group(room, .498 * sign, -.459, .48, -sign * .76);
    for (let i = 0; i < 29; i++) {
      const a = random() * tau, r = .17 * random();
      const leaf = bead(branch, leaves[i % 3], Math.cos(a) * r, .017 * random(), Math.sin(a) * r * .47, .018, .066, .011);
      leaf.rotation.set(.41 + random(), 0, 1.2 * Math.cos(a));
    }
    for (let i = 0; i < 11; i++) {
      bead(branch, berries, random() * .21 - .105, .014 + random() * .043, random() * .065, .018);
    }
  }
  const pile = group(room, -.273, -.543, .393, -.24);
  for (const [i, cover] of [m.matte('#1a3b36'), m.velvet, m.walnut].entries()) {
    const volume = group(pile, 0, i * .049, 0, i * .28);
    box(volume, m.paper, .196, .038, .135, 0, .023, 0, .006);
    for (const y of [.004, .044]) box(volume, cover, .208, .009, .15, 0, y, 0, .004);
    box(volume, cover, .207, .048, .017, 0, .024, .074, .008);
    for (const x of [-.081, -.066, .066, .081]) box(volume, m.brass, .005, .045, .005, x, .024, .083);
  }
}

export function createStudy(m) {
  const room = new THREE.Group(), random = randomSequence(271);
  // Thin coats of lead-white paint leave the grain under the enamel.
  // Keep the dark polish on the plinth, book bindings and inkwell.
  const wood = m.walnut.map.image;
  const paint = paintedTexture(wood.width, wood.height, c => {
    c.fillStyle = '#fffdfa'; c.fillRect(0, 0, wood.width, wood.height);
    c.globalAlpha = .085; c.drawImage(wood, 0, 0);
  });
  paint.wrapS = paint.wrapT = THREE.RepeatWrapping;
  const ivory = m.walnut.clone();
  ivory.map = paint; ivory.color.set('#fffdfb'); ivory.bumpScale = .0012;
  ivory.clearcoat = .18; ivory.clearcoatRoughness = .49;
  const enamel = ivory.clone();
  enamel.color.set('#ffffff'); enamel.clearcoat = .46;
  m = { ...m, ivory, enamel, recess: m.matte('#cdb4ae'), brocade: roseSilk(m) };
  floor(room, m); windowAndDrapes(room, m); bookcases(room, m, random);
  writingDesk(room, m); chair(room, m); winterSprigs(room, m, random);
  dusting(room, m.snow, -.324, -.396, .428, .061, .018, .034);
  miniatureFirs(room, m, random);
  batch(room);
  room.name = 'pupitre-miniature-study';
  // Allow clear glass around the study. The snow rests just inside the
  // circular brass seat and the bookshelves clear the curved side walls.
  room.scale.set(.765, .795, .765);
  room.position.y = -.11;
  const lamp = new THREE.PointLight('#ffd59f', .16, .84, 2);
  lamp.position.set(-.365, .179, -.02);
  // Low-intensity light scattered by the water around the tiny shade.
  const glow = paintedTexture(128, 128, c => {
    const light = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    light.addColorStop(0, '#fff3c3'); light.addColorStop(.31, '#ffb45189');
    light.addColorStop(.61, '#e6782b2a'); light.addColorStop(1, '#d36b1900');
    c.fillStyle = light; c.fillRect(0, 0, 128, 128);
  });
  // Use a point, like the flakes, so the glow never becomes an opaque
  // square in the desk's normal and depth prepass.
  const halo = new THREE.Points(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]),
    new THREE.PointsMaterial({ map: glow, blending: THREE.AdditiveBlending, sizeAttenuation: false,
      depthWrite: false, opacity: .52 }));
  lamp.add(halo); room.add(lamp);
  return { room, lamp, halo };
}
