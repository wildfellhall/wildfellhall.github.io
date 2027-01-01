import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { createDesk, createEnvironment, DESK } from './desk.js';
import { createDeskCamera, roomView } from './desk-camera.js';
import { createWritingRoom } from './writing-room.js';
import { createCarpet } from './ornaments.js';
import { createDeskInteraction } from './desk-interaction.js';
import { createControlFrame } from './control-frame.js';
import { createBook } from './book.js';
import { createGazette, connectArchive } from './gazette.js';
import { applyWoodCoordinates } from './wood-finish.js';
import { createQuill } from './quill.js';
import { connectQuill } from './quill-panel.js';
import { createGardenVase } from './garden-vase.js';
import { createSnowGlobe } from './snow-globe.js';
import { connectProjectInfo } from './project-info.js';
import { parseBookText } from './book-text.js';

const room = document.querySelector('#room'), canvas = document.querySelector('#desk');
const status = document.querySelector('#render-status');
const bookText = fetch(`${import.meta.env.BASE_URL}book.txt`, { cache: 'no-cache' }).then(response => {
  if (!response.ok) throw new Error(`Book text: HTTP ${response.status}`);
  return response.text();
}).catch(error => { console.warn('The book text could not be loaded; keeping its decorated pages:', error); return ''; });
const lightButton = document.querySelector('#light-toggle'), viewButton = document.querySelector('#view-toggle');
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let evening = false, close = false, engine;
connectProjectInfo();
connectQuill();
lightButton.addEventListener('click', () => {
  evening = !evening;
  lightButton.setAttribute('aria-pressed', String(evening));
  lightButton.setAttribute('aria-label', evening ? 'Change to afternoon light' : 'Change to evening light');
  room.classList.toggle('is-evening', evening);
  status.textContent = evening ? 'Warm evening light.' : 'Soft afternoon light.';
  engine?.invalidate();
});
function setDetail(value) {
  close = value;
  viewButton.setAttribute('aria-pressed', String(close));
  viewButton.setAttribute('aria-label', close ? 'Return to the whole desk' : 'Look closer at the desk');
  room.classList.toggle('is-close', close);
  status.textContent = close ? 'A closer view of the carved drawers, porcelain knobs, and cabriole legs.' : 'An elevated view of the antique writing desk.';
  engine?.invalidate();
}
viewButton.addEventListener('click', () => setDetail(!close));

async function init() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  // Match the wallpaper beside the window after filmic tone mapping.
  const dayPaper = new THREE.Color('#e9b6b1'), duskPaper = new THREE.Color('#cca192');
  scene.background = dayPaper.clone();
  scene.fog = new THREE.FogExp2('#b9afa0', .009);
  const camera = createDeskCamera();
  let environment = createEnvironment(renderer, scene);
  const hemisphere = new THREE.HemisphereLight('#e9edf1', '#8d7561', .42);
  scene.add(hemisphere);
  const sunlight = new THREE.DirectionalLight('#fff0d6', 3.0);
  sunlight.position.set(-11, 9, 8);
  sunlight.target.position.set(0, -2, 0);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(1024, 1024);
  Object.assign(sunlight.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: .5, far: 40 });
  sunlight.shadow.bias = -.00008;
  sunlight.shadow.normalBias = .018;
  sunlight.shadow.radius = 7;
  sunlight.shadow.blurSamples = 12;
  scene.add(sunlight, sunlight.target);
  // Sample a broad window opening: each light contributes a fraction of the
  // illumination, with independently filtered shadows for a soft penumbra.
  const windowLights = [sunlight];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const light = sunlight.clone();
    light.target = sunlight.target;
    light.position.set(-11 + Math.cos(a) * 1.6, 9 + Math.sin(a) * 1.8, 8 + Math.cos(a) * 1.2);
    windowLights.push(light); scene.add(light);
  }
  const fill = new THREE.DirectionalLight('#dfe7ee', .32);
  fill.position.set(9, 3, 7); scene.add(fill);
  const rim = new THREE.DirectionalLight('#fff3e3', .45);
  rim.position.set(-2, 6, -8); scene.add(rim);
  const [desk, carpet, interior, book, gazette] = await Promise.all([
    createDesk(renderer), createCarpet(renderer), createWritingRoom(DESK.floorY),
    bookText.then(text => createBook(DESK.surfaceY, text, renderer.capabilities.maxTextureSize)),
    createGazette(DESK.surfaceY, renderer.capabilities.maxTextureSize).catch(error => {
      console.warn('Gazette unavailable:', error);
      return null;
    }),
  ]);
  interior.setEnvironment(scene.environment);
  const controlFrame = await createControlFrame(document.querySelector('.desk-controls')).catch(error => {
    console.warn('Using the still metal frame:', error);
    return null;
  });
  await document.fonts.load('36px "Archive Pica"').catch(() => {});
  const globe = createSnowGlobe(desk.surfaceMaterial);
  const vase = createGardenVase();
  const quill = createQuill();
  // The two outer ornaments have separate responsive layers in the fallback.
  vase.group.visible = globe.group.visible = !room.hasAttribute('data-capture-background');
  desk.writingSurface.add(globe.group, vase.group, quill.group);
  const furniture = new THREE.Group();
  furniture.add(interior.group, carpet, desk.group);
  // Continue the desktop's actual grain field beneath the close reading view.
  const readingGround = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), desk.surfaceMaterial);
  readingGround.rotation.x = -Math.PI / 2; readingGround.position.y = DESK.surfaceY;
  applyWoodCoordinates(readingGround);
  readingGround.receiveShadow = true; readingGround.visible = false;
  scene.add(furniture, book.group, readingGround);
  if (gazette) scene.add(gazette.group);
  renderer.shadowMap.needsUpdate = true;

  // Small-scale occlusion makes the carved undercuts read without painting black outlines.
  const composer = new EffectComposer(renderer);
  composer.renderTarget1.samples = 4; composer.renderTarget2.samples = 4;
  composer.addPass(new RenderPass(scene, camera));
  const ao = new GTAOPass(scene, camera, 512, 512);
  ao.updateGtaoMaterial({ radius: .48, thickness: 1, distanceExponent: 1.6, scale: 1.20, samples: 16 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, samples: 16 });
  ao.blendIntensity = .80;
  composer.addPass(ao); composer.addPass(globe.output(camera, ao.depthTexture));

  let width = 0, height = 0, frame = 0, lastTime = 0;
  let graphicsAvailable = true;
  let currentLight = 0, currentDetail = 0, wasReading = false;
  const interaction = createDeskInteraction({ canvas, room, camera, desk, book, gazette, globe, vase, quill, status, invalidate, resetView: () => setDetail(false) });
  const afternoon = new THREE.Color('#fff0d6'), dusk = new THREE.Color('#ffcb94');
  const sky = new THREE.Color('#e9edf1'), duskSky = new THREE.Color('#b9c0d0');
  function resize() {
    width = room.clientWidth; height = room.clientHeight;
    renderer.setSize(width, height, false); composer.setSize(width, height);
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  }
  function invalidate() { if (!frame && !document.hidden && graphicsAvailable) frame = requestAnimationFrame(render); }
  function render(now) {
    frame = 0;
    const delta = Math.min((now - (lastTime || now - 16)) / 1000, .05); lastTime = now;
    const factor = motionQuery.matches ? 1 : 1 - Math.exp(-delta * 6);
    const desiredLight = evening ? 1 : 0, desiredDetail = close ? 1 : 0;
    currentLight = THREE.MathUtils.lerp(currentLight, desiredLight, factor);
    scene.background.lerpColors(dayPaper, duskPaper, currentLight);
    currentDetail = THREE.MathUtils.lerp(currentDetail, desiredDetail, factor);
    for (const light of windowLights) {
      light.color.copy(afternoon).lerp(dusk, currentLight);
      light.intensity = (2.78 - currentLight * .68) / windowLights.length;
    }
    hemisphere.color.copy(sky).lerp(duskSky, currentLight);
    hemisphere.intensity = .42 - currentLight * .10;
    renderer.toneMappingExposure = .94 - currentLight * .06;
    // Place the publications from this frame's settled state, including when
    // reduced motion completes an opening in a single frame.
    const drawers = interaction.animateDrawers(delta, motionQuery.matches);
    const pages = book.animate(delta, motionQuery.matches);
    const newspaper = gazette?.animate(delta, motionQuery.matches);
    const aspect = width / height;
    const { target, direction, portrait, height: viewHeight, width: viewWidth } = roomView(aspect, currentDetail);
    if (!interaction.reading) {
      book.place(viewWidth, portrait); gazette?.place(viewWidth, portrait);
      if (quill.place(viewWidth, portrait, book.group.position.x)) renderer.shadowMap.needsUpdate = true;
      if (vase.place(viewWidth, portrait, currentDetail)) renderer.shadowMap.needsUpdate = true;
      if (globe.place(viewWidth, portrait, currentDetail)) renderer.shadowMap.needsUpdate = true;
    }
    book.group.visible = interaction.readingPublication !== 'gazette';
    if (gazette) { gazette.group.visible = interaction.readingPublication !== 'book'; gazette.twine.visible = !interaction.reading; }
    furniture.visible = !interaction.reading; readingGround.visible = interaction.reading;
    if (wasReading !== interaction.reading) { renderer.shadowMap.needsUpdate = true; wasReading = interaction.reading; }
    interior.setLight(currentLight);
    interaction.applyCamera(target, direction, viewHeight, aspect, currentDetail);
    camera.position.copy(target).addScaledVector(direction, camera.focus);
    camera.lookAt(target); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    if (!interaction.reading) interior.cutaway(camera.position);
    if (drawers.changed || pages.changed || newspaper?.changed) renderer.shadowMap.needsUpdate = true;
    globe.update(currentLight, 0, interaction.reading);
    composer.render();
    controlFrame?.render(currentLight);
    interaction.projectButtons();
    const unsettled = Math.abs(currentLight - desiredLight) > .0005 || Math.abs(currentDetail - desiredDetail) > .0005;
    if (unsettled || drawers.unsettled || pages.unsettled || newspaper?.unsettled) invalidate();
  }
  motionQuery.addEventListener('change', invalidate);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
    else { lastTime = 0; invalidate(); }
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault(); graphicsAvailable = false; cancelAnimationFrame(frame); frame = 0;
    interaction.setEnabled(false);
    room.classList.remove('is-ready'); document.querySelector('.desk-controls').hidden = true;
    status.textContent = 'Showing the still desk while the graphics connection recovers.';
  });
  canvas.addEventListener('webglcontextrestored', () => {
    graphicsAvailable = true; lastTime = 0;
    // Environment render targets lose their pixels with the context. Rebuild
    // the room reflections so the gilt and leather recover with the geometry.
    environment.dispose(); environment = createEnvironment(renderer, scene);
    interior.setEnvironment(scene.environment);
    renderer.shadowMap.needsUpdate = true; room.classList.add('is-ready');
    interaction.setEnabled(true); document.querySelector('.desk-controls').hidden = false; invalidate();
    status.textContent = 'The writing room is ready.';
  });
  new ResizeObserver(resize).observe(room); resize();
  render(performance.now());
  room.classList.add('is-ready'); document.querySelector('.desk-controls').hidden = false;
  interaction.setEnabled(true);
  status.textContent = 'The writing room is ready.';
  return { invalidate };
}
init().then(result => { engine = result; }).catch(error => {
  console.error('The 3D desk could not be loaded:', error);
  room.classList.add('is-fallback');
  connectArchive({ status, fallback: true });
  status.textContent = 'Showing a still version of the writing desk.';
  lightButton.disabled = viewButton.disabled = true;
  document.querySelector('.desk-controls').hidden = true;
  document.querySelector('#drawer-controls').hidden = true;
  document.querySelector('#book-controls').hidden = true;
  bookText.then(text => {
    const transcript = document.querySelector('#book-transcript'); transcript.replaceChildren();
    transcript.setAttribute('aria-label', 'Book text');
    for (const block of parseBookText(text)) if (block.type === 'paragraph') {
      const p = document.createElement('p'); p.textContent = block.text; transcript.append(p);
    }
    transcript.hidden = !transcript.childElementCount;
  });
});
