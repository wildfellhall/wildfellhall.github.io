import * as THREE from 'three';
import { bead, box, mesh, wire } from './globe-workshop.js';
import { roseGlass, tracery } from './rose-fanlight.js';
import { dressWindow } from './window-drapery.js';

const r = 2.73,
  shoulder = 3.29;

// Lay out the rose motifs on a half disc, then spring two mirrored arcs
// from the jambs. At the crown they meet with a small change in slope.
// The offset is the distance of each arc's centre past the window axis.
function pointArch(fanlight) {
  const offset = r * 0.58;
  fanlight.traverse((part) => {
    if (!part.isMesh) return;
    const { position } = part.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      // Beads use a scaled unit sphere. Work in window coordinates so
      // their centres stay on the intersections of the brass ribs.
      const x = Math.abs(position.getX(i) * part.scale.x + part.position.x);
      const y = position.getY(i) * part.scale.y + part.position.y - shoulder;
      if (y <= 0) continue;
      const rise = 0.775 * Math.sqrt(1 + 2 * offset / (r + x));
      position.setY(i, position.getY(i) + (y * (rise - 1)) / part.scale.y);
    }
    part.geometry.computeVertexNormals();
  });
}

function glazing() {
  // Separate strips above and below the spring line keep the garden
  // undistorted and the painted leading registered with the brass ribs.
  const pane = new THREE.PlaneGeometry(1, 1, 128, 2);
  const { uv, position } = pane.attributes;
  for (let i = 0; i < uv.count; i++) {
    const angle = (uv.getX(i) - 0.5) * Math.PI;
    const x = r * Math.sin(angle);
    const row = uv.getY(i);
    const y = row === 1 ? shoulder + r * Math.cos(angle) : row * 2 * shoulder;
    position.setXYZ(i, x, y, 0);
    uv.setXY(i, 0.5 + x / (2 * r), y / (shoulder + r));
  }
  return pane;
}

async function garden() {
  const loader = new THREE.TextureLoader();
  const [afternoon, evening] = await Promise.all(
    ['day', 'twilight'].map(async (light) => {
      const texture = await loader.loadAsync(`${import.meta.env.BASE_URL}materials/garden-${light}.webp`);
      texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    }),
  );
  // Cross-fade the two baked views in linear light. A little sky reflected
  // at the edges of the panes softens the view past the window frame.
  return new THREE.ShaderMaterial({
    uniforms: {
      afternoon: { value: afternoon },
      evening: { value: evening },
      glass: { value: roseGlass(r, shoulder) },
      dusk: { value: 0 },
    },
    vertexShader: `
      varying vec2 pane;
      varying vec3 eye;
      void main() {
        pane = uv;
        eye = cameraPosition - (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 pane;
      varying vec3 eye;
      uniform sampler2D afternoon, evening, glass;
      uniform float dusk;
      void main() {
        // The distant garden moves behind the fixed ironwork and wavy glass.
        vec3 sight = normalize(eye);
        vec2 ripple = sin(pane.yx * 74. + sin(pane * 34.) * 2.) * .0012;
        vec2 uv = vec2(.5 + .68 * (pane.x - .5), .10 + pane.y * .85);
        uv += ripple - sight.xy * vec2(.15, .09);
        vec3 day = texture2D(afternoon, uv).rgb * 1.76 + vec3(.09,.086,.067);
        vec3 dim = texture2D(evening, uv).rgb * .78 + vec3(.016,.019,.034);
        float reflection = pow(abs(pane.x - .5) * 2., 4.) * .16;
        vec4 pattern = texture2D(glass, pane);
        vec3 enamel = pattern.rgb * mix(1.53, .42, dusk);
        vec3 view = mix(mix(day, dim, dusk), enamel, pattern.a);
        reflection += .12 * pow(1. - abs(sight.z), 2.);
        gl_FragColor = vec4(view + reflection * (1. - .8*dusk), 1.);
      }`,
  });
}

export async function createCasement(parent, m) {
  const gardenView = await garden();
  const fanlight = new THREE.Group();
  parent.add(fanlight);
  mesh(fanlight, glazing(), gardenView, 0, 0, 0.036);
  for (const [radius, depth, finish, z] of [
    [2.785, 0.16, m.cream, 0.14],
    [2.97, 0.065, m.trim, 0.14],
    [2.908, 0.018, m.gold, 0.25],
    [2.654, 0.042, m.cream, 0.21],
  ]) {
    mesh(fanlight, new THREE.TorusGeometry(radius, depth, 10, 80, Math.PI), finish, 0, shoulder, z);
    for (const side of [-1, 1])
      box(parent, finish, 2 * depth, shoulder, 2 * depth, radius * side, shoulder / 2, z, depth * 0.35);
  }
  tracery(fanlight, m, shoulder);
  pointArch(fanlight);
  for (const x of [-1.34, 0, 1.34])
    box(parent, m.cream, x ? 0.083 : 0.265, shoulder, 0.145, x, shoulder / 2, 0.144, 0.018);
  for (const y of [0, shoulder / 3, (2 * shoulder) / 3, shoulder])
    box(parent, m.cream, 5.44, y === shoulder ? 0.15 : 0.08, 0.145, 0, y, 0.156, 0.016);
  for (const [y, w, d] of [
    [-0.21, 5.97, 0.28],
    [-0.08, 6.28, 0.47],
    [0, 6.46, 0.63],
  ])
    box(parent, m.cream, w, 0.135, d, 0, y, d / 2, 0.032);
  for (const side of [-1, 1]) {
    // A pair of swan-neck handles and the escutcheons below the latch.
    const x = side * 0.085;
    bead(parent, m.gold, x, 1.84, 0.242, 0.064, 0.202, 0.036);
    wire(
      parent,
      m.gold,
      [
        [x, 1.9, 0.25],
        [x, 1.92, 0.37],
        [x, 1.72, 0.4],
        [x, 1.66, 0.36],
      ],
      0.036,
    );
    bead(parent, m.cream, x, 1.68, 0.38, 0.045, 0.1, 0.055);
  }
  dressWindow(parent, m);
  return (amount) => {
    gardenView.uniforms.dusk.value = amount;
  };
}
