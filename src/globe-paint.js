import { paintedTexture } from './globe-workshop.js';

const tau = Math.PI * 2;

// Broken, slightly ragged brush marks in a thin coat of colour. Keep
// pigment variation large enough to survive the miniature's mip levels.
function brush(c, random, count, length, width) {
  const { width: w, height: h } = c.canvas;
  for (let i = 0; i < count; i++) {
    const x = random() * (w + length) - length, y = random() * h;
    c.fillStyle = random() < .46 ? '#ffefd818' : '#3014241d';
    c.fillRect(x, y + Math.sin(x * .074 + y) * 2, 1 + length * random() ** 2, .7 + random() * width);
  }
}

// The back of the window is a painted insert. Layer progressively darker
// washes behind the house lights and stipple snow onto the nearest trees.
export function winterLandscape() {
  return paintedTexture(384, 512, (c, random) => {
    const sky = c.createLinearGradient(0, 0, 0, 330);
    for (const [t, color] of [[0, '#666b94'], [.42, '#d38da4'], [.75, '#f6c2bf'], [1, '#ffdcac']]) {
      sky.addColorStop(t, color);
    }
    c.fillStyle = sky; c.fillRect(0, 0, 384, 512);
    const halo = c.createRadialGradient(206, 170, 12, 206, 170, 82);
    halo.addColorStop(0, '#fff2c3ca'); halo.addColorStop(1, '#fef5d000');
    c.fillStyle = halo; c.fillRect(116, 80, 180, 180);
    c.fillStyle = '#ffefce'; c.beginPath(); c.arc(206, 170, 20, 0, tau); c.fill();
    for (let layer = 0; layer < 3; layer++) {
      c.fillStyle = ['#caa1b1', '#a288a5', '#746982'][layer];
      c.beginPath(); c.moveTo(0, 512);
      for (let x = 0; x <= 384; x += 4) {
        c.lineTo(x, 247 + layer * 19 - 15 * Math.sin(x * .03 + layer * 2) - 12 * random());
      }
      c.lineTo(384, 512); c.fill();
    }
    for (const [x, y, w] of [[107, 269, 41], [216, 276, 32], [259, 261, 53], [173, 282, 48]]) {
      c.fillStyle = '#344254'; c.fillRect(x - w / 2, y - 9, w, 28);
      c.fillRect(x + w * .24, y - 26, 6, 21);
      c.strokeStyle = '#d6dce3'; c.lineWidth = 5;
      c.beginPath(); c.moveTo(x - w * .62, y - 7); c.lineTo(x, y - w * .55);
      c.lineTo(x + w * .62, y - 7); c.fill(); c.stroke();
      c.fillStyle = '#ffce75';
      for (const dx of [-.24, .14]) c.fillRect(x + dx * w, y - 2, 6, 9);
    }
    for (let i = 0; i < 34; i++) {
      const x = random() * 384, y = 322 + random() * 123;
      const h = 46 + (1 - Math.exp(-((x - 191) ** 2) / 5700)) * 139 * random();
      c.fillStyle = '#203d50'; c.fillRect(x, y - h, 3, h + 95);
      for (let j = 0; j < 74; j++) {
        const f = random(), side = random() < .5 ? -1 : 1;
        const a = y - h * (1 - f), reach = h * (.022 + f * (.08 + .19 * random()));
        c.strokeStyle = j > 62 ? '#adc6d2' : j % 4 ? '#1d3a4d' : '#36586a';
        c.lineWidth = j > 62 ? 2 : 4.5;
        c.beginPath(); c.moveTo(x, a); c.lineTo(x + side * reach, a + reach * .53); c.stroke();
      }
    }
    brush(c, random, 6600, 22, 2);
    c.fillStyle = '#fff5d8';
    for (let i = 0; i < 192; i++) {
      c.beginPath(); c.arc(random() * 384, random() * 440, .4 + random() ** 2 * 2.2, 0, tau); c.fill();
    }
    const shade = c.createRadialGradient(192, 213, 57, 192, 213, 233);
    shade.addColorStop(0, '#1c223100'); shade.addColorStop(1, '#44263d88');
    c.fillStyle = shade; c.fillRect(0, 0, 384, 512);
  });
}

const bindings = ['#8f2237', '#16615b', '#855530', '#612641', '#485d2b', '#99291b', '#233b5e', '#52211b'];

// A single atlas wraps all the rounded spines. Each small dab of gilding
// is intentionally wider than it would be on a full-sized binding.
export function bindingPaint(m) {
  const map = paintedTexture(1024, 384, (c, random) => {
    for (const [i, color] of bindings.entries()) {
      c.save(); c.translate(i * 128, 0);
      c.fillStyle = color; c.fillRect(0, 0, 128, 384);
      c.fillStyle = '#1d0a14a2'; c.fillRect(0, 76, 128, 69);
      for (const y of [24, 58, 152, 291, 348]) {
        c.fillStyle = '#2c110cbc'; c.fillRect(0, y + 6, 128, 12);
        c.fillStyle = '#c79250'; c.fillRect(0, y, 128, 6 + random() * 3);
        c.fillStyle = '#f6d293'; c.fillRect(0, y, 128, 3);
      }
      c.fillStyle = '#b88953';
      for (const side of [-1, 1]) {
        c.fillRect(64 + side * 43, 167, 3, 116);
        for (const y of [93, 111, 122]) c.fillRect(64, y, side * (18 + random() * 13), 5);
      }
      for (let k = 0; k < 6; k++) {
        c.beginPath(); c.ellipse(64, 226, 4, 12 + 8 * (i % 3), k * Math.PI / 6, 0, tau); c.fill();
      }
      const shoulder = c.createLinearGradient(0, 0, 128, 0);
      for (const [x, tint] of [[0, '#160c08b9'], [.19, '#ffca712e'], [.42, '#ffda9507'], [1, '#120614aa']]) {
        shoulder.addColorStop(x, tint);
      }
      c.fillStyle = shoulder; c.fillRect(0, 0, 128, 384);
      const recess = c.createLinearGradient(0, 0, 0, 384);
      recess.addColorStop(0, '#1a0b04a8'); recess.addColorStop(.21, '#3c160400');
      recess.addColorStop(.8, '#0b061100'); recess.addColorStop(1, '#0b091ace');
      c.fillStyle = recess; c.fillRect(0, 0, 128, 384);
      c.restore();
    }
    brush(c, random, 13100, 27, 4);
  });
  return m.matte('#fff2db', { map, roughness: .72, bumpMap: map, bumpScale: .00048 });
}

export function bindVolume(geometry, w, h, index) {
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    const x = uv.getX(i) * 2 - 1, y = uv.getY(i);
    const roll = Math.cos(x * Math.PI / 2);
    const rib = Math.max(0, Math.cos((y - .09) * 23.6)) ** 6;
    position.setXYZ(i, x * w * .5, y * h, .064 + roll * w * .156 + rib * .0012);
    uv.setXY(i, (index + .5 + x * .48) / bindings.length, y);
  }
  geometry.computeVertexNormals();
}

export function tooledLeather(m) {
  const leather = paintedTexture(512, 256, (c, random) => {
    c.fillStyle = '#ca6487'; c.fillRect(0, 0, 512, 256);
    const shade = c.createRadialGradient(215, 124, 60, 256, 128, 268);
    shade.addColorStop(0, '#f6b8c22a'); shade.addColorStop(1, '#631b4099');
    c.fillStyle = shade; c.fillRect(0, 0, 512, 256);
    c.strokeStyle = '#dbb579'; c.lineWidth = 3; c.strokeRect(9, 9, 494, 238);
    c.lineWidth = 1.8; c.strokeRect(15, 15, 482, 226);
    for (const x of [0, 512]) for (const y of [0, 256]) {
      c.save(); c.translate(x, y); c.scale(x ? -1 : 1, y ? -1 : 1);
      c.beginPath(); c.arc(15, 15, 26, 0, Math.PI / 2); c.stroke();
      c.fillStyle = '#edcb8a';
      for (let i = 0; i < 3; i++) {
        c.beginPath(); c.ellipse(27, 27, 3, 9, i * .75, 0, tau); c.fill();
      }
      c.restore();
    }
    brush(c, random, 12500, 5, 1.5);
  });
  return m.matte('#fff6e9', { map: leather, bumpMap: leather, bumpScale: .001, roughness: .64 });
}

// Paint a small repeating sprig with separate strokes for the raised petals
// and shadowed leaves. Use the same motif on the silk and the tea service.
function sprig(c, x, y, scale, angle) {
  c.save(); c.translate(x, y); c.rotate(angle); c.scale(scale, scale);
  c.lineWidth = 2.6; c.strokeStyle = '#694835';
  c.beginPath(); c.moveTo(0, 23); c.quadraticCurveTo(-10, 12, 0, -4); c.stroke();
  for (const [cx, cy, radius, tilt, color] of [
    [-12, 9, 10, -1.05, '#576043'], [6, 14, 12, .93, '#465e43'], [13, 3, 9, .39, '#939054'],
    [-9, -3, 9, -.82, '#a73749'], [5, -7, 10, .7, '#8d2640'], [0, 0, 10, 1.1, '#bc3850'],
    [6, -5, 8, 1.1, '#f39984'], [-5, -7, 7, -.85, '#f7b595'], [0, -4, 5, .79, '#9a2940'],
    [-2, -7, 3, 1.23, '#ffe0ab'],
  ]) {
    c.fillStyle = color; c.beginPath(); c.ellipse(cx, cy, radius * .53, radius, tilt, 0, tau); c.fill();
  }
  c.restore();
}

export function roseSilk(m) {
  const map = paintedTexture(256, 512, (c, random) => {
    c.fillStyle = '#fa9cb8'; c.fillRect(0, 0, 256, 512);
    for (let col = 0; col < 4; col++) {
      const x = 32 + 64 * col;
      c.fillStyle = '#ffdedd66'; c.fillRect(x - 12, 0, 24, 512);
      c.beginPath(); c.strokeStyle = '#ffe9bcd9'; c.lineWidth = 2.4;
      for (let y = 0; y <= 512; y += 2) c.lineTo(x + 17 * Math.sin(y * tau / 128), y);
      c.stroke();
      for (let i = 0; i < 4; i++) {
        const y = i * 128 + 32 + 64 * (col % 2);
        sprig(c, x, y, .94 + .22 * random(), col % 2 ? .5 : -.5);
        c.fillStyle = '#f5d298'; c.beginPath(); c.arc(x, y + 48, 4, 0, tau); c.fill();
      }
    }
    brush(c, random, 9200, 8, 1.3);
  });
  const fabric = m.rose.clone();
  fabric.map = map; fabric.color.set('#fffaff'); fabric.sheen = .42; fabric.roughness = .77;
  return fabric;
}

export function porcelainPaint(m) {
  const glaze = paintedTexture(384, 128, (c, random) => {
    c.fillStyle = '#fff2df'; c.fillRect(0, 0, 384, 128);
    c.fillStyle = '#af7b3f'; c.fillRect(0, 23, 384, 6); c.fillRect(0, 110, 384, 4);
    for (let i = 0; i < 5; i++) sprig(c, 25 + i * 77, 68, 1.46, -.21 + random() * .4);
  });
  return m.matte('#fff4ed', { roughness: .25, map: glaze });
}
