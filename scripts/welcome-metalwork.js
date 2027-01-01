// This scene is rendered by capture-welcome.mjs, outside the visitor's render loop.
import * as THREE from 'three';
import { createEnvironment } from '../src/desk.js';
import { crestRelief, crestFieldHeight } from '../src/name-crest.js';
import { crestContactTexture } from '../src/crest-contact.js';

const plateWidth = 4.6, plateHeight = 2.8;
const fieldScale = plateHeight / 1.11;

// Project the wear across the assembled ornament. The exposed edges keep
// their polish while oxide remains at the roots of leaves and between petals.
function burnishedRelief(geometry, brass, petals = false) {
  const p = geometry.attributes.position;
  const colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const lift = petals ? z - .093 : z - crestFieldHeight(x, y / fieldScale);
    const polish = THREE.MathUtils.smoothstep(lift, .003, petals ? .079 : .032);
    const mottle = Math.sin(49 * x + 31 * y) * Math.sin(37 * y - 21 * x);
    const light = .66 + .61 * polish + .07 * mottle;
    colors[3 * i] = light;
    colors[3 * i + 1] = light * (.87 + .15 * polish);
    colors[3 * i + 2] = light * (.67 + .45 * polish);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const metal = brass.clone();
  metal.vertexColors = true;
  metal.color.set(petals ? '#a77f55' : '#a48a5e');
  metal.roughness = petals ? .41 : .42;
  return new THREE.Mesh(geometry, metal);
}

// Both the gridded field and the moulding follow four gently bowed facets.
// On the boundary x/rx - y/ry = 2t - 1, so the texture can follow the same
// curve without remapping or bending the lettering.
const bow = .18;
function edgeDistance(x, y) {
  const t = (1 + Math.abs(x) - Math.abs(y)) / 2;
  return Math.abs(x) + Math.abs(y) - 2 * bow * t * (1 - t);
}

function rail(t, offset, miter = false) {
  const rx = plateWidth / 2, ry = plateHeight / 2;
  const curve = bow * t * (1 - t), slope = bow * (1 - 2 * t);
  const x = rx * (t + curve), y = ry * (1 - t + curve);
  const nx = ry * (1 - slope), ny = rx * (1 + slope);
  const length = Math.hypot(nx, ny);
  if (miter) {
    const scale = offset * length / (t * nx + (1 - t) * ny);
    return [x + scale * t, y + scale * (1 - t)];
  }
  return [x + offset * nx / length, y + offset * ny / length];
}

function diamondRim(crest, brass) {
  // A rolled inner lip, hollow, broad convex rail and two narrow outer fillets.
  const section = [[-.092,.018],[-.092,.057],[-.086,.078],[-.077,.084],[-.068,.076],
    [-.062,.06],[-.053,.054],[-.044,.063],[-.038,.081],[-.027,.094],
    [-.012,.102],[.003,.104],[.018,.1],[.03,.088],[.039,.066],[.047,.057],
    [.055,.063],[.062,.077],[.074,.079],[.081,.068],[.084,.048],[.084,.018]];
  const positions = [], indices = [], n = section.length, steps = 112;
  const beads = [], marks = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const base = positions.length / 3;
    for (let i = 0; i <= steps; i++) {
      for (const [offset, z] of section) {
        const [x, y] = rail(i / steps, offset, true);
        positions.push(sx * x, sy * y, z);
      }
      if (!i) continue;
      for (let j = 0; j < n; j++) {
        const a = base + (i - 1) * n + j, b = base + (i - 1) * n + (j + 1) % n;
        if (sx === sy) indices.push(a, a+n, b, b, a+n, b+n);
        else indices.push(a, b, a+n, b, b+n, a+n);
      }
    }
    for (let i = 1; i < 64; i++) {
      const [x, y] = rail(i / 64, -.056, true);
      beads.push([sx * x, sy * y, .077, .0125]);
    }
    for (let i = 1; i < 104; i++) {
      const [x, y] = rail(i / 104, .069, true);
      marks.push([sx * x, sy * y, .079, .008]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const rim = new THREE.Mesh(geometry, brass);
  rim.name = 'gilt-lozenge-moulding';
  crest.add(rim);
  const gold = brass.clone();
  gold.color.set('#bd995d'); gold.roughness = .38;
  beadwork(crest, [...beads, ...marks], gold);
}

function beadwork(crest, beads, metal) {
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), metal, beads.length);
  const matrix = new THREE.Matrix4();
  beads.forEach(([x, y, z, r], i) => {
    mesh.setMatrixAt(i, matrix.makeScale(r, r, r * .82).setPosition(x, y, z));
  });
  crest.add(mesh);
}

// A pear-shaped drop at the foot and small round seed pearls at the vine joints.
// Transform the rolled setting with the stone so the rim hugs its outline.
function setPearls(crest, gold) {
  const nacre = new THREE.MeshPhysicalMaterial({
    color: '#e4cdbb', metalness: .09, roughness: .31, clearcoat: .48,
    clearcoatRoughness: .21, iridescence: .18,
  });
  function inset(x, y, rx, ry, taper = 0) {
    const stone = new THREE.SphereGeometry(1, 48, 32);
    const bezel = new THREE.TorusGeometry(1, .18, 16, 64);
    for (const geometry of [stone, bezel]) {
      const p = geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = p.getY(i);
        p.setXYZ(i, rx * p.getX(i) * (1 + taper * v), ry * v, rx * p.getZ(i) * .87);
      }
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, geometry === stone ? nacre : gold);
      mesh.position.set(x, y, geometry === stone ? .132 : .146);
      crest.add(mesh);
    }
  }
  inset(0, -1.548, .075, .102, .29);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const [x, y] = rail(1.666 / 2.7, .139);
    inset(sx * x, sy * y, .039, .039);
  }
}

function carvedBorder(crest, brass) {
  diamondRim(crest, brass);
  const { leaf, scroll, rose, finish } = crestRelief({ carved: true });
  const buds = [[0, -1.676, .115, .026]];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    // Local coordinates run along, then outward from, one sloping rail.
    // Each vine leaves the casting and curls back, leaving openwork between them.
    const point = ([u, v]) => rail(u / 2.7, v);
    const vine = (path, radius, bud = 0) => {
      const points = path.map(point);
      scroll(points, sx, sy, radius);
      if (bud) {
        const [x, y] = points.at(-1);
        buds.push([sx * x, sy * y, .116, bud]);
      }
    };
    const blade = (u, v, tilt, length, width) => {
      const [x, y] = point([u, v]), [a, b] = point([u + .01, v]);
      leaf(x, y, Math.atan2(b - y, a - x) + tilt, length, width, sx, sy);
    };
    vine([[0,0],[.19,.13],[.41,.266],[.62,.26],[.73,.139],[.63,.059],
      [.476,.081],[.46,.178],[.562,.197],[.589,.151],[.55,.132]], .021, .023);
    vine([[.22,.076],[.39,.213],[.54,.25],[.695,.21],[.80,.093],[.98,.025]], .009);
    vine([[.53,.034],[.83,.09],[1.12,.263],[1.39,.335],[1.58,.245],[1.59,.126],
      [1.47,.07],[1.337,.123],[1.354,.218],[1.454,.232],[1.49,.182],[1.439,.159]], .022, .027);
    vine([[.82,.048],[1.08,.233],[1.208,.235],[1.261,.132],[1.194,.075],
      [1.11,.096],[1.131,.155],[1.171,.141]], .011, .017);
    vine([[1.19,.263],[1.41,.283],[1.64,.174],[1.828,.067],[2.1,.013]], .01);
    vine([[2.69,.012],[2.34,.14],[2.12,.273],[1.89,.282],[1.742,.178],
      [1.795,.077],[1.94,.067],[2.012,.15],[1.941,.207],[1.875,.166],[1.914,.139]], .021, .025);
    vine([[2.47,.042],[2.244,.181],[2.13,.171],[2.103,.087],[2.167,.065],
      [2.201,.118],[2.165,.125]], .011, .016);
    vine([[1.535,.04],[1.802,.274],[1.994,.322],[2.22,.266],[2.367,.141]], .009);
    blade(.085,.066,.64,.27,.054);
    blade(.26,.188,.31,.195,.038);
    blade(.74,.068,.94,.245,.045);
    blade(.86,.111,.18,.208,.036);
    blade(1.07,.235,.36,.236,.038);
    blade(1.621,.093,2.12,.18,.032);
    blade(1.68,.092,.99,.185,.035);
    blade(2.36,.14,2.49,.26,.048);
    blade(2.57,.05,2.97,.236,.045);
    const [rx, ry] = point([.89,.13]);
    rose(sx * rx, sy * ry, .082);

    // Interior tendrils taper into the field, below the pierced outer vines.
    scroll([[.01,1.31],[.125,1.115],[.297,.997],[.436,.961],[.474,1.023],
      [.389,1.054],[.36,1.012],[.393,.998]], sx, sy, .014);
    scroll([[.018,1.053],[.158,.925],[.409,.893],[.69,.93]], sx, sy, .008);
    leaf(.022,1.266,-1.01,.226,.058,sx,sy);
    leaf(.179,1.08,-.38,.174,.036,sx,sy);
    scroll([[2.241,.004],[2.011,.097],[1.82,.195],[1.661,.169],
      [1.62,.089],[1.696,.059],[1.729,.106],[1.69,.131]], sx, sy, .015);
    scroll([[2.17,.01],[1.931,.011],[1.81,.061],[1.833,.114],[1.875,.091]], sx, sy, .009);
    leaf(2.15,.024,2.72,.233,.051,sx,sy);
    leaf(1.908,.142,2.94,.18,.031,sx,sy);
    // Fluted fan at the crown and a pair of returning loops at the foot.
    if (sy > 0) {
      leaf(.011,1.409,1.10,.233,.05,sx,sy);
      leaf(.01,1.411,.65,.226,.047,sx,sy);
      scroll([[.025,1.466],[.158,1.598],[.28,1.55],[.266,1.471],
        [.213,1.494],[.228,1.52]],sx,sy,.014);
    } else {
      scroll([[0,1.677],[.118,1.548],[.156,1.432],[.097,1.362],
        [.04,1.401],[.077,1.468]],sx,sy,.018);
      leaf(.031,1.417,.73,.207,.038,sx,sy);
    }
    leaf(2.283,.01,.37,.236,.046,sx,sy);
  }
  leaf(0,1.41,Math.PI/2,.27,.059,1,1);
  rose(0,1.364,.144);
  for (const sx of [-1,1]) {
    leaf(2.32,0,0,.275,.066,sx,1);
    rose(sx * 2.255,0,.121);
  }
  const { stems, petals } = finish();
  const p = stems.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const edge = edgeDistance(x * 2 / plateWidth, y * 2 / plateHeight);
    const rise = THREE.MathUtils.smoothstep(edge, .87, .987);
    p.setZ(i, p.getZ(i) - .079 + crestFieldHeight(x, y / fieldScale) + .006 + .064 * rise);
  }
  petals.scale(1, 1, .76);
  petals.translate(0, 0, .063);
  crest.add(burnishedRelief(stems, brass), burnishedRelief(petals, brass, true));
  const gold = brass.clone();
  gold.color.set('#bc955e'); gold.roughness = .37;
  beadwork(crest, buds, gold);
  setPearls(crest, gold);
}

// Warm studio walls, a tall divided window and a thinner reflection from a
// side window. Perspective moves these reflections across the curved gilt plate.
function windowLight(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color('#756a5f');
  function panel(x, y, w, h, power, angle, color) {
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide,
    });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    pane.position.set(x, y, 4); pane.rotation.z = angle;
    room.add(pane);
  }
  panel(-1.28, .32, .42, 2.65, 4.3, -.46, '#fff7eb');
  panel(-.76, .32, .095, 2.65, 1.9, -.46, '#ffe8cd');
  panel(1.14, .16, .14, 2.67, 4.5, -.46, '#fff5e8');
  panel(.56, .14, .135, 2.67, .82, -.46, '#f3f5ff');
  panel(-.49, .18, .085, 2.4, .55, -.46, '#faf2e8');
  panel(-.26, .89, 2.4, .42, 2.2, -.10, '#fffcf3');
  panel(.22, -1.01, 2.5, .48, .91, -.09, '#eab586');
  // High light from the window glances off the sloping walls of the cuts.
  panel(-4.6, 4.1, 6.4, 6.8, .82, -.3, '#fff5df');
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, .01);
  pmrem.dispose();
  return env.texture;
}

// Fine graver cuts in the ground follow the curves of the applied foliage.
// These shallower strokes taper at both ends, like the hatching on a dial.
function chaseCorners(ctx, width, height, depth, surface, roughness) {
  ctx.clearRect(-plateWidth / 2, -plateHeight / 2, plateWidth, plateHeight);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    ctx.save();
    ctx.scale(sx, sy);
    ctx.lineWidth = .004;
    ctx.stroke(new Path2D(`
      M.003 1.102 C.126 .882 .414 .801 .683 .871
      C.874 .93 .667 1.013 .669 .938
      M2.04 .062 C1.802 .261 1.506 .306 1.526 .145
      C1.536 .055 1.598 .101 1.572 .124
    `));
    ctx.fill(new Path2D(`
      M.07 1.06 Q.173 .893 .523 .817 Q.189 .908 .07 1.06
      M1.927 .13 Q1.711 .287 1.553 .263 Q1.718 .307 1.927 .13
    `));
    ctx.restore();
  }
  const mask = ctx.getImageData(0, 0, width, height).data;
  for (let i = 0; i < depth.length; i++) {
    const j = i * 4, cut = mask[j + 3] / 255;
    if (!cut) continue;
    depth[i] = Math.max(depth[i], .00125 * cut);
    for (let channel = 0; channel < 3; channel++) surface[j + channel] *= 1 - .46 * cut;
    roughness[j + 1] += 21 * cut;
  }
}

// Rasterise joined strokes together, so loops have a continuous engraved edge.
function inscriptionDepth(lines, width, height, surface, roughness) {
  const mask = document.createElement('canvas');
  mask.width = width; mask.height = height;
  const ctx = mask.getContext('2d');
  ctx.translate(width / 2, height / 2);
  ctx.scale(width / plateWidth, height / plateHeight);
  for (const { path, cx, cy, scaleX, scaleY, y } of lines) {
    ctx.save();
    ctx.translate(0, y);
    ctx.scale(scaleX, -scaleY);
    ctx.translate(-cx, -cy);
    const shape = new Path2D(path);
    ctx.fill(shape);
    ctx.lineWidth = .005 / scaleX;
    ctx.lineJoin = 'round';
    ctx.stroke(shape);
    ctx.restore();
  }
  const coverage = ctx.getImageData(0, 0, width, height).data;

  // Locate the edge between pixels using the antialiased outline. Each sample
  // contributes to a narrow band of distances on both sides of the cut.
  const radius = 23, distance = new Float32Array(width * height).fill(radius * radius);
  const alpha = i => coverage[i * 4 + 3] / 255;
  for (let i = radius * width; i < distance.length - radius * width; i++) {
    const a = alpha(i);
    if (!a) continue;
    const dx = alpha(i + 1) - alpha(i - 1), dy = alpha(i + width) - alpha(i - width);
    if (!dx && !dy) continue;
    const offset = (.5 - a) / Math.hypot(dx, dy);
    for (let y = -radius; y <= radius; y++) {
      const row = i + y * width, y2 = (y - dy * offset) ** 2;
      for (let x = -radius; x <= radius; x++) {
        const d2 = y2 + (x - dx * offset) ** 2;
        if (d2 < distance[row + x]) distance[row + x] = d2;
      }
    }
  }
  // A V-shaped graver enters farther on broad strokes. The worn bevel scatters
  // the light across the lip of the cut, with darker patina in the groove.
  for (let i = 0; i < distance.length; i++) {
    const d = Math.sqrt(distance[i]) * (alpha(i) >= .5 ? 1 : -1);
    const depth = Math.max(0, d + 2.95);
    distance[i] = depth * .66 * plateWidth / width;
    const bevel = THREE.MathUtils.smoothstep(d, -5.1, -1.7);
    if (!bevel) continue;
    const patina = THREE.MathUtils.smoothstep(depth, .6, 5.7);
    const j = i * 4, wear = 1 - .18 * bevel - .49 * patina;
    surface[j] *= wear;
    surface[j + 1] *= wear * (1 - .04 * bevel - .11 * patina);
    surface[j + 2] *= wear * (1 - .10 * bevel - .11 * patina);
    // A satin lip around the cut preserves a little of the plate's brushing.
    roughness[j + 1] = THREE.MathUtils.lerp(roughness[j + 1], 216 - 29 * patina, .97 * bevel);
  }
  chaseCorners(ctx, width, height, distance, surface, roughness);
  return distance;
}

function brushedPlate(renderer, lines) {
  const width = 3072, height = 2 * Math.round(width * plateHeight / plateWidth / 2);
  const surface = new Uint8ClampedArray(width * height * 4), normals = new Uint8ClampedArray(surface.length);
  const roughness = new Uint8ClampedArray(surface.length);
  let seed = 1848;
  const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) - .5;
  const cells = Float32Array.from({ length: 256 * 256 }, noise);
  function patches(x, y) {
    const left = Math.floor(x), top = Math.floor(y), u = x - left, v = y - top;
    const index = (left & 255) + (top & 255) * 256;
    const row = i => cells[i & 65535] * (1 - u) + cells[(i + 1) & 65535] * u;
    return row(index) * (1 - v) + row(index + 256) * v;
  }
  for (let y = 0; y < height; y++) {
    const brush = noise();
    let stroke = noise();
    for (let x = 0; x < width; x++) {
      // Faint interrupted polishing marks in one direction. The bead recess
      // keeps its oxide and a rougher finish than the exposed central field.
      stroke = .963 * stroke + .037 * noise();
      const grain = noise(), rub = brush * .43 + stroke * 2.4 + grain * .32;
      const edge = edgeDistance(x / width * 2 - 1, y / height * 2 - 1);
      const age = patches(x / 56, y / 57) + patches(x / 19, y / 18) * .64 + patches(x / 5, y / 5) * .45;
      const tarnish = THREE.MathUtils.smoothstep(edge + age * .11 + rub * .04, .70, .985);
      const offset = (y * width + x) * 4;
      const polish = 1 + rub * .085 - tarnish * .36 + age * .063;
      surface.set([190 * polish, 164 * polish, 126 * polish, 255], offset);
      normals.set([128 + noise() * 2.1 + age * 1.7, 128 + rub * 14 + grain * 5, 255, 255], offset);
      roughness[offset + 1] = 74 + 11 * rub + age * 5 + 30 * tarnish;
    }
  }
  // Fine scuffs interrupt the polishing grain. Their two lips reflect the
  // window in different directions and fade out at the ends of the stroke.
  for (let i = 0; i < 730; i++) {
    const x = width * (noise() + .5), y = height * (noise() + .5);
    const length = 7 + (noise() + .5) ** 3 * 125;
    const angle = noise() * (i % 5 === 0 ? Math.PI : .26);
    const tilt = noise() * 60;
    for (let step = 0; step < length; step++) {
      const u = Math.round(x + step * Math.cos(angle)), v = Math.round(y + step * Math.sin(angle));
      if (u >= width || v < 0 || v + 1 >= height) break;
      const offset = 4 * (v * width + u);
      const slope = tilt * Math.sin(Math.PI * step / length);
      normals[offset + 1] += slope;
      normals[offset + width * 4 + 1] -= slope;
      roughness[offset + 1] -= Math.abs(slope) * .9;
    }
  }
  const depth = inscriptionDepth(lines, width, height, surface, roughness);
  function texture(data) {
    const map = new THREE.DataTexture(new Uint8Array(data.buffer), width, height);
    map.generateMipmaps = true;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.needsUpdate = true;
    return map;
  }
  const map = texture(surface);
  map.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.MeshPhysicalMaterial({
    map, normalMap: texture(normals), metalness: .965, roughnessMap: texture(roughness),
    roughness: .676, anisotropy: .155, anisotropyRotation: Math.PI / 2,
    envMap: windowLight(renderer), envMapIntensity: 1.14,
  });
  // Displace the actual metal so the sloping facets receive and cast shadows.
  const geometry = new THREE.PlaneGeometry(plateWidth, plateHeight, width / 2, height / 2);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const col = 2 * (i % (width / 2 + 1)), row = height - 2 * Math.floor(i / (width / 2 + 1));
    const j = row * width + col;
    const cut = row && row < height && col && col < width
      ? (depth[j] + depth[j - 1] + depth[j - width] + depth[j - width - 1]) * .25 : 0;
    p.setZ(i, crestFieldHeight(x, y / fieldScale) - cut);
  }
  // Keep the engraving grid uniform and cut away the excess beneath the rim.
  const indices = geometry.index.array;
  let count = 0;
  for (let i = 0; i < indices.length; i += 6) {
    const v = indices[i];
    if (edgeDistance(p.getX(v) * 2 / plateWidth, p.getY(v) * 2 / plateHeight) > 1) continue;
    for (let k = 0; k < 6; k++) indices[count++] = indices[i + k];
  }
  geometry.setIndex(new THREE.BufferAttribute(indices.subarray(0, count), 1));
  geometry.computeVertexNormals();
  const field = new THREE.Mesh(geometry, plate);
  field.name = 'worked-metal-field';
  return field;
}

export function renderWelcome(canvas, lines) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setSize(3150, 2100);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  createEnvironment(renderer, scene);
  const camera = new THREE.PerspectiveCamera(2 * Math.atan(1.80 / 7) * 180 / Math.PI, 3 / 2, .1, 20);
  camera.position.z = 7;
  const brass = new THREE.MeshStandardMaterial({ color: '#987b56', metalness: .91, roughness: .48 });
  const crest = new THREE.Group();
  const field = brushedPlate(renderer, lines);
  crest.add(field);
  carvedBorder(crest, brass);
  crest.traverse(object => {
    if (object.isMesh) object.castShadow = object.receiveShadow = true;
  });
  field.material.aoMap = crestContactTexture(renderer, crest);
  scene.add(crest);
  // Sample a broad source so raised petals cast a softer shadow than the type.
  for (let i = 0; i < 6; i++) {
    const angle = 2 * Math.PI * i / 6;
    const key = new THREE.DirectionalLight('#ffefd9', 2.6 / 6);
    key.position.set(-3.4 + 1.1 * Math.cos(angle), 4.3 + 1.45 * Math.sin(angle), 5.7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -2.7, right: 2.7, top: 2.4, bottom: -2.4, near: .1, far: 18 });
    key.shadow.bias = -.00002;
    key.shadow.normalBias = .0008;
    scene.add(key, key.target);
  }
  const rim = new THREE.DirectionalLight('#fff2db', 1.1);
  rim.position.set(4, -1, 1.2);
  const fill = new THREE.HemisphereLight('#fff6ea', '#a08d84', .6);
  scene.add(rim, fill);
  renderer.render(scene, camera);
  return canvas.toDataURL();
}
