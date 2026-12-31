import * as THREE from 'three';

// A long lens keeps the front and back edges of the desk in proportion.
export function createDeskCamera() {
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 100);
  camera.focus = 32;
  return camera;
}

export function roomView(aspect, detail) {
  const landscape = THREE.MathUtils.smoothstep(aspect, 0.8, 1.4);
  const overview = 1 - detail;
  // Face the inscription squarely from above. Aiming a little forward
  // keeps the patterned rug and the fully extended drawer knobs in view.
  const pitch = THREE.MathUtils.degToRad(34 + (28 + 2 * landscape) * overview);
  const direction = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
  const target = new THREE.Vector3(0, -2.55 + 0.9 * overview, 1.05 + 0.2 * overview);
  const deskHeight = THREE.MathUtils.clamp(17.8 / aspect, 12.9, 17.55);
  // The closer view still needs room for the folded Gazette and book
  // on either side of the crest. Phones use the compact arrangement.
  const portrait = aspect <= 0.75;
  const closeHeight = THREE.MathUtils.clamp((portrait ? 7.45 : 15.8) / aspect, 12.7, 17.4);
  const height = THREE.MathUtils.lerp(deskHeight, closeHeight / 1.14, detail);
  return { target, direction, portrait, height, width: height * aspect };
}

// Use Pupitre's polar stops. Leave azimuth unlimited so a drag can travel
// around the whole desk. Store the chosen angle separately from the presets
// so it survives resizing and the straight-down publication readers.
export function createDeskOrbit() {
  const angles = new THREE.Spherical();
  let custom = false;
  return {
    get custom() {
      return custom;
    },
    rotate(horizontal, vertical) {
      angles.theta += horizontal;
      angles.phi = THREE.MathUtils.clamp(angles.phi + vertical, 0.04, 1.48);
      custom = true;
    },
    apply(direction) {
      if (custom) direction.setFromSpherical(angles);
      else angles.setFromVector3(direction);
    },
    faceDrawers() {
      angles.set(1, Math.PI / 3, 0);
      custom = true;
    },
    reset() {
      custom = false;
    },
  };
}

// From the narrow ends a foot can project well past the front edge of
// the default frame. Fit the eight outer points vertically, leaving the
// closer inspection preset and the actual object placement independent.
const bounds = [];
for (const x of [-1, 1])
  for (const z of [-1, 1]) {
    bounds.push(new THREE.Vector3(x * 7.6, 0.2, z * 3.8), new THREE.Vector3(x * 7, -6, z * 3.3));
  }
export function overviewHeight(camera, target, direction, height) {
  // Ease back to the wider room framing as the view drops to window
  // height. The opening view and the drawer inspection stay independent.
  const overhead = THREE.MathUtils.smoothstep(direction.y, 0.54, 0.88);
  height = THREE.MathUtils.lerp(18.9, height, overhead);
  const up = new THREE.Vector3(0, 1, 0).projectOnPlane(direction).normalize();
  const relative = new THREE.Vector3();
  for (const point of bounds) {
    relative.subVectors(point, target);
    const scale = camera.focus / (camera.focus - relative.dot(direction));
    height = Math.max(height, (Math.abs(relative.dot(up)) * scale) / 0.47);
  }
  return height;
}

// Measure the frame in scene units at the focus plane. This lets touch,
// keyboard navigation and wheel zoom share the same co-ordinates.
export function frameCamera(camera, height, aspect) {
  camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(height / (2 * camera.focus)));
  camera.aspect = aspect;
}

export function frameSize(camera) {
  const height = (2 * camera.focus * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / camera.zoom;
  return new THREE.Vector2(height * camera.aspect, height);
}

export function projectedScale(camera, point) {
  const depth = camera.isPerspectiveCamera ? -point.clone().applyMatrix4(camera.matrixWorldInverse).z : 1;
  return (0.5 * camera.projectionMatrix.elements[5]) / depth;
}
