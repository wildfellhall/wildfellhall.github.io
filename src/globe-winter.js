import * as THREE from 'three';
import { group, mesh, randomSequence, turn } from './globe-workshop.js';
import { noiseField } from './globe-finishes.js';

const tau = 2 * Math.PI;
const noise = noiseField(randomSequence(923));

// A continuous bed of settled powder, from the hidden lower face of the
// stopper to a broken, thinning edge that just laps over the carpet.
export function snowBed(room, m) {
  const profile = [[.01, -.79], [.85, -.79], [.91, -.75], [.958, -.676], [.986, -.593],
    [.973, -.536], [.94, -.48], [.89, -.452], [.82, -.447], [.75, -.46], [.69, -.478],
    [.64, -.513], [.607, -.531], [.56, -.549], [.515, -.566], [.01, -.566]];
  const bed = new THREE.PlaneGeometry(1, 1, 164, profile.length - 1);
  const { position, uv } = bed.attributes;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), a = tau * u;
    const [radius, height] = profile[Math.round(uv.getY(i) * (profile.length - 1))];
    const ripple = noise(u, .18, 11, 1) * .032 + noise(u, .27, 23, 2) * .014;
    const r = radius + ripple * (1 - THREE.MathUtils.smoothstep(radius, .59, .99));
    const x = r * Math.sin(a), z = r * Math.cos(a);
    const lump = noise(x + 1, z + 1, 6, 6) * .034 + noise(x + 1, z + 1, 16, 16) * .015 +
      noise(x + 1, z + 1, 44, 44) * .007;
    const y = height + (lump - .035 * Math.max(0, Math.cos(a * 2))) * THREE.MathUtils.smoothstep(height, -.566, -.47);
    position.setXYZ(i, x, y, z); uv.setXY(i, x * 2, z * 2);
  }
  bed.computeVertexNormals();
  mesh(room, bed, m.snow);
}

// Shallow irregular caps moulded to ledges, book covers and the arched
// cornice. A round footprint at the ends lets powder spill over the lip.
export function dusting(parent, mat, x, y, z, w, h, d, curve = () => 0) {
  const cap = new THREE.SphereGeometry(1, 34, 16);
  const { position, uv } = cap.attributes;
  for (let i = 0; i < position.count; i++) {
    const a = position.getX(i), b = position.getY(i), c = position.getZ(i);
    const u = Math.sign(a) * Math.abs(a) ** .73;
    const coarseness = noise(u + 1, c + 1, 9, 5) * .19 + noise(u + 1, c + 1, 24, 13) * .1;
    const load = .9 + .46 * noise(u + 1, c + 1, 3, 2) + coarseness;
    position.setXYZ(i, u * w, curve(u) + h * (b * load + coarseness), c * d * (1 + coarseness));
    uv.setXY(i, a * w * 3, c * d * 3);
  }
  cap.computeVertexNormals();
  mesh(parent, cap, mat, x, y, z);
}

// Bottle-brush firs. Each downward sweeping bough carries a fan of needles
// with shorter, upturned branches flocked along its upper surface.
export function miniatureFirs(room, m, random) {
  const greens = [m.matte('#16352d'), m.matte('#355348'), m.matte('#688479'), m.snow];
  const finishes = greens.map(material => {
    const finish = material.clone();
    finish.side = THREE.DoubleSide;
    return finish;
  });
  for (const [x, z, height] of [[-.744, .038, .7], [-.673, .317, .39], [.743, .081, .55]]) {
    const tree = group(room, x, -.52, z, random() * tau);
    turn(tree, m.walnut, [[.03, 0], [.007, height]], 0, 0, 0, 8);
    const fans = greens.map(() => []);
    for (let branch = 0; branch < 192; branch++) {
      const t = branch / 192, a = branch * 2.4;
      const reach = (.025 + (1 - t) ** .8 * .259) * height * (.75 + .42 * random());
      const rise = (.18 + t * .8) * height;
      const drift = .28 + .35 * random() - t * .86;
      const snowy = random() < .29 + t * .47;
      const p = (dist, side, lift) => [
        reach * (dist * Math.sin(a) + side * Math.cos(a)),
        rise + reach * (lift - drift * dist + .18 * dist ** 3),
        reach * (dist * Math.cos(a) - side * Math.sin(a)),
      ];
      for (let k = 0; k < 9; k++) {
        const f = k * .094, spread = (.12 + random() * .2) * (1 - .68 * f);
        for (const s of [-1, 1]) {
          const tip = p(f + .27, s * spread, .13 * random());
          const tint = snowy && k > 3 ? 3 : Math.floor(random() * 2 + f);
          fans[tint].push(...p(f, 0, 0), ...tip, ...p(f + .24, 0, .08));
        }
      }
    }
    fans.forEach((positions, i) => {
      const needles = new THREE.BufferGeometry();
      needles.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      needles.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(positions.length / 3 * 2), 2));
      needles.computeVertexNormals();
      mesh(tree, needles, finishes[i]);
    });
    dusting(tree, m.snow, 0, height * .981, 0, .023, .04, .021);
  }
}
