import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createDeskCamera,
  createDeskOrbit,
  frameCamera,
  frameSize,
  overviewHeight,
  projectedScale,
  roomView,
} from '../src/desk-camera.js';

function deskCamera(aspect, detail) {
  const camera = createDeskCamera();
  const view = roomView(aspect, detail);
  frameCamera(camera, view.height, aspect);
  camera.position.copy(view.target).addScaledVector(view.direction, camera.focus);
  camera.lookAt(view.target);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return { camera, view };
}

test('the room view frames the desk, with the nearest leg clear of the controls', () => {
  for (const aspect of [4 / 3, 1.44, 16 / 9, 21 / 9]) {
    const { camera } = deskCamera(aspect, 0);
    const corners = [];
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        corners.push(new THREE.Vector3(x * 7.6, 0.2, z * 3.8).project(camera));
        const foot = new THREE.Vector3(x * 7, -6, z * 3.3).project(camera);
        assert.ok(Math.abs(foot.x) < 1 && Math.abs(foot.y) < 0.96);
        assert.ok(foot.x < 0 || foot.y > -0.7);
      }
    const bounds = new THREE.Box3().setFromPoints(corners);
    assert.ok(bounds.min.x > -1 && bounds.max.x < 1);
    assert.ok(bounds.getSize(new THREE.Vector3()).x * aspect > 2, 'The desk spans at least one viewport height');
  }
});

test('projection keeps the picking area scaled to the glass during inspection', () => {
  for (const aspect of [390 / 844, 0.75, 0.8, 1, 1.44, 2.37])
    for (const detail of [0, 0.5, 1]) {
      const { camera, view } = deskCamera(aspect, detail);
      const anchor = view.portrait ? new THREE.Vector3(2.2, 0.85, -2.5) : new THREE.Vector3(5.36, 1.04, 2.42);
      camera.zoom = 2.3;
      const size = frameSize(camera);
      assert.ok(Math.abs(view.width - size.x * camera.zoom) < 1e-6);
      camera.setViewOffset(size.x, size.y, 1, -1, size.x, size.y);
      const top = anchor.clone().add(new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion));
      const height = top.project(camera).y - anchor.clone().project(camera).y;
      assert.ok(Math.abs(projectedScale(camera, anchor) * 2 - height) < 1e-6);
    }
});

test('an orbit can circle the desk repeatedly, tilt to both stops and reset to the current preset', () => {
  const orbit = createDeskOrbit();
  const initial = roomView(1.45, 0).direction,
    direction = initial.clone();
  orbit.apply(direction);
  orbit.rotate(5 * Math.PI, 0);
  orbit.apply(direction);
  assert.ok(direction.distanceTo(new THREE.Vector3(-initial.x, initial.y, -initial.z)) < 1e-8);
  orbit.rotate(Math.PI, 0);
  orbit.apply(direction);
  assert.ok(direction.distanceTo(initial) < 1e-8);
  const phone = roomView(0.46, 0).direction;
  direction.copy(phone);
  orbit.apply(direction);
  assert.ok(direction.distanceTo(initial) < 1e-8, 'Resizing preserves a hand-picked angle');
  for (const [delta, stop] of [
    [-50, 0.04],
    [50, 1.48],
  ]) {
    orbit.rotate(0, delta);
    orbit.apply(direction);
    assert.ok(Math.abs(Math.acos(direction.y) - stop) < 1e-8);
  }
  orbit.reset();
  direction.copy(phone);
  orbit.apply(direction);
  assert.ok(direction.equals(phone));
});

test('orbiting the overview leaves headroom for the top and clearance below the feet', () => {
  const { camera, view } = deskCamera(1.44, 0);
  const { target, direction, height } = view;
  assert.equal(overviewHeight(camera, target, direction, height), height);
  for (let azimuth = 0; azimuth < 360; azimuth += 10) {
    for (const polar of [0.04, 0.32, 0.77, 1.17, 1.48]) {
      direction.setFromSphericalCoords(1, polar, THREE.MathUtils.degToRad(azimuth));
      frameCamera(camera, overviewHeight(camera, target, direction, height), 1.44);
      camera.position.copy(target).addScaledVector(direction, camera.focus);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          const corner = new THREE.Vector3(x * 7.6, 0.2, z * 3.8).project(camera);
          const foot = new THREE.Vector3(x * 7, -6, z * 3.3).project(camera);
          assert.ok(Math.abs(corner.y) < 0.95 && Math.abs(foot.y) < 0.95);
        }
    }
  }
});
