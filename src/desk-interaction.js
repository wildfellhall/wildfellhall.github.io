import * as THREE from 'three';
import { createDeskOrbit, frameCamera, frameSize, overviewHeight, projectedScale } from './desk-camera.js';
import { connectArchive } from './gazette.js';

export function createDeskInteraction({ canvas, room, camera, desk, book, gazette, globe, vase, quill, status, invalidate, resetView }) {
  const zoomIn = document.querySelector('#zoom-in'), zoomOut = document.querySelector('#zoom-out');
  const projects = [
    { id: 'pupitre', model: globe, link: document.querySelector('#pupitre-globe'), span: 2, offset: .095 },
    { id: 'quote-garden', model: vase, link: document.querySelector('#quote-garden-vase'), span: 2.65, offset: 0 },
    { id: 'quill', model: quill, link: document.querySelector('#quill-pen'), span: 1.48, offset: 0 },
  ];
  let focusedProject = null;
  for (const project of projects) {
    project.touch = new THREE.Vector2();
    project.link.addEventListener('focus', () => { focusedProject = project.model; invalidate(); });
  }
  const drawerControls = document.querySelector('#drawer-controls');
  const buttons = [...drawerControls.querySelectorAll('button')];
  const names = ['left', 'centre', 'right'];
  const bookControls = document.querySelector('#book-controls');
  const transcript = document.querySelector('#book-transcript');
  const bookClose = document.querySelector('#book-close');
  const bookRead = document.querySelector('#book-read'), viewToggle = document.querySelector('#view-toggle');
  const viewReset = document.querySelector('#view-reset');
  const gazetteButton = document.querySelector('#gazette-hotspot'), gazetteTools = document.querySelector('#gazette-tools');
  const gazettePrevious = document.querySelector('#gazette-previous'), gazetteNext = document.querySelector('#gazette-next');
  let activePublication = 'book', reader = 'book';
  const readingObject = () => reader === 'gazette' ? gazette : book;
  const bookCloseIcon = bookClose.innerHTML, bookReadIcon = bookRead.innerHTML;
  const newspaperIcon = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" aria-hidden="true"><path d="M6 5h20v23H6ZM9 9h14M9 12h14M9 16h6v8H9ZM18 16h5m-5 4h5m-5 4h5"/></svg>';
  let toolbarPublication = 'book';
  const bookButtons = [...bookControls.querySelectorAll('button')];
  const orbit = createDeskOrbit();
  const pan = new THREE.Vector2(), pointers = new Map(), raycaster = new THREE.Raycaster();
  // The glass encloses the whole study, so no inner joinery needs picking.
  raycaster.layers.enable(globe.glassLayer);
  const pickMeshes = [];
  desk.group.traverse(object => {
    // Relief follows the backing timber, whose simpler surfaces provide the
    // same picking area without testing every small carved leaf on each move.
    if (object.isMesh && object.name !== 'ivory-relief' && object.parent !== globe.study) pickMeshes.push(object);
  });
  book.group.traverse(object => { if (object.isMesh && object.userData.bookPick) pickMeshes.push(object); });
  gazette?.group.traverse(object => { if (object.isMesh && object.userData.gazettePick) pickMeshes.push(object); });
  if (gazette) connectArchive({ gazette, invalidate, status });
  else connectArchive({ invalidate, status, fallback: true });
  let zoom = 1, gesture = null, enabled = false, focusedDrawer = null, focusedBook = null;
  let lastBookPhase = 'closed', lastBookPage = 0;
  let reading = false, deskView = null, ownedFullscreen = false, pendingTap = 0, lastTap = null;
  const MAX_ZOOM = 2.8;
  // Pull back to the same room dimensions from either lens angle.
  // The readers stop at the fitted spread.
  const minimumZoom = () => {
    if (reading) return 1;
    const frame = frameSize(camera).multiplyScalar(camera.zoom);
    return THREE.MathUtils.clamp(Math.min(frame.x / 44, frame.y / 38), .14, .5);
  };
  function updateZoomControls() {
    zoomIn.disabled = zoom >= MAX_ZOOM - .001;
    zoomOut.disabled = zoom <= minimumZoom() + .001;
  }
  const size = () => canvas.getBoundingClientRect();
  const visible = () => frameSize(camera);
  function limits() {
    if (reading) {
      const view = visible();
      return new THREE.Vector2(Math.max(0, (readingObject().width - view.x) / 2 + .12), Math.max(0, (readingObject().depth - view.y) / 2 + .12));
    }
    const view = visible(), cropped = 8.1 - view.x / 2;
    // Allow the lens to follow a desk object from the first zoom step.
    // On wide screens the desk can still fit entirely inside a zoomed frame.
    const travel = 1 - 1 / zoom;
    const horizontal = Math.max(2.8, 8.1 * travel, cropped + 1.2);
    return new THREE.Vector2(Math.min(6.6, horizontal), Math.max(2.6, 7.5 * travel, 7.5 - view.y / 2));
  }
  function clampPan() {
    const limit = limits();
    pan.x = THREE.MathUtils.clamp(pan.x, -limit.x, limit.x);
    pan.y = THREE.MathUtils.clamp(pan.y, -limit.y, limit.y);
  }
  function setZoom(value, anchor) {
    if (!enabled) return;
    const next = THREE.MathUtils.clamp(value, minimumZoom(), MAX_ZOOM), rect = size(), before = visible();
    const ratio = next / zoom;
    // Keep the point under the mouse or pinch midpoint stationary.
    if (next < 1 && next < zoom) {
      // Pull back towards the centre of the room even from a close-up.
      pan.multiplyScalar((next - minimumZoom()) / (zoom - minimumZoom()));
    } else if (anchor) {
      pan.x += ((anchor.x - rect.left) / rect.width - .5) * before.x * (1 - 1 / ratio);
      pan.y += (.5 - (anchor.y - rect.top) / rect.height) * before.y * (1 - 1 / ratio);
    }
    camera.zoom *= ratio; zoom = next;
    clampPan(); invalidate();
    updateZoomControls();
  }
  function reset() {
    if (!reading) { orbit.reset(); resetView(); }
    setZoom(1); pan.set(0, 0); invalidate();
  }
  function clearTap() {
    clearTimeout(pendingTap); pendingTap = 0; lastTap = null;
  }
  function readingControls() {
    room.classList.toggle('is-reading', reading);
    room.dataset.bookReading = String(reading && reader === 'book');
    room.dataset.gazetteReading = String(reading && reader === 'gazette');
    bookControls.hidden = !enabled || (reading && reader !== 'book');
    gazetteButton.hidden = !enabled || !gazette || (reading && reader !== 'gazette');
    drawerControls.hidden = !enabled || reading;
    for (const { link } of projects) link.hidden = reading;
    bookRead.setAttribute('aria-pressed', String(reading));
    bookRead.setAttribute('aria-label', reading ? 'Return to desk' : activePublication === 'gazette' ? 'Read Gazette full screen' : 'Read book full screen');
    viewReset.setAttribute('aria-label', reading ? `Fit ${reader === 'gazette' ? 'Gazette' : 'book'} to screen` : 'Reset view');
    updateZoomControls();
  }
  function leaveReading() {
    if (!reading) return;
    clearTap(); reading = false;
    zoom = deskView.zoom; pan.copy(deskView.pan); deskView = null;
    focusedBook = focusedDrawer = null;
    readingControls(); invalidate(); canvas.focus({ preventScroll: true });
    status.textContent = 'Returned to the desk. Your reading place is preserved.';
    if (document.fullscreenElement === room) document.exitFullscreen().catch(() => {});
  }
  function enterReading(publication = 'book') {
    if (!enabled || reading) return;
    clearTap(); reader = activePublication = publication; deskView = { zoom, pan: pan.clone() };
    reading = true; zoom = 1; pan.set(0, 0); focusedBook = focusedDrawer = null;
    if (reader === 'gazette') gazette.activate('open'); else book.motion.open();
    readingControls(); invalidate(); canvas.focus({ preventScroll: true });
    status.textContent = 'Full-screen reading view. Click the pages or use the arrow keys to turn them. Press Escape to return to the desk.';
    // The viewport reader also works on browsers that do not offer fullscreen
    // or reject the request. Keep the request within the user's input event.
    if (room.requestFullscreen && !document.fullscreenElement) {
      room.requestFullscreen().then(() => {
        if (!reading && document.fullscreenElement === room) document.exitFullscreen().catch(() => {});
      }).catch(() => {});
    }
  }
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement === room) ownedFullscreen = true;
    else if (ownedFullscreen) { ownedFullscreen = false; leaveReading(); }
    invalidate();
  });
  // Reaching the first/last page disables the focused navigation button;
  // browsers can move focus to the body. Escape must still leave the reader.
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && reading && !document.querySelector('#gazette-archive').open) {
      event.preventDefault(); event.stopPropagation(); leaveReading();
    }
  }, true);
  function hitTarget({ clientX: x, clientY: y, pointerType }) {
    const rect = size();
    raycaster.setFromCamera(new THREE.Vector2((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2), camera);
    const hit = raycaster.intersectObjects(pickMeshes.filter(mesh => {
      for (let object = mesh; object; object = object.parent) if (!object.visible) return false;
      return true;
    }), false)[0];
    // Respect occlusion: clicking the top above a closed drawer does nothing.
    for (let object = hit?.object; object; object = object.parent) {
      if (object.userData.globePick) return 'pupitre';
      if (object.userData.quillPick) return 'quill';
      if (object.userData.vasePick) return 'quote-garden';
      if (object.userData.gazettePick) return 'gazette:toggle';
      if (object.userData.bookAction) return `book:${object.userData.bookAction}`;
      if (object.userData.drawerIndex !== undefined) return `drawer:${object.userData.drawerIndex}`;
    }
    // Keep a minimum 44px tap area, giving visible publications and drawers priority.
    if (pointerType === 'touch' && !reading) {
      for (const { id, model, touch } of projects) {
        if (model.group.visible && Math.abs(x - rect.left - touch.x) <= 22 &&
            Math.abs(y - rect.top - touch.y) <= 22) return id;
      }
    }
    return null;
  }
  function activateBook(action) {
    clearTap(); activePublication = 'book';
    if (action !== 'close') gazette?.activate('close');
    if (reading && (action === 'close' || action === 'toggle' || (action === 'previous' && book.motion.page === 0))) leaveReading();
    if (!enabled || !book.activate(action)) return;
    if (!book.motion.opened || action === 'close') bookButtons[0].focus({ preventScroll: true });
    status.textContent = action === 'next' || action === 'previous'
      ? 'Turning an aged paper page.' : book.motion.opened
        ? 'The Tenant of Wildfell Hall is opening. Click the right page to turn forward, or the left to turn back. Press Escape to close.'
        : 'The Tenant of Wildfell Hall is closing.';
    invalidate();
  }
  function activateGazette(action) {
    if (!enabled || !gazette) return;
    clearTap(); activePublication = 'gazette';
    if (reading && (action === 'close' || action === 'toggle')) leaveReading();
    if (action !== 'close' && !reading) book.activate('close');
    gazette.activate(action); readingControls(); invalidate();
    status.textContent = gazette.opened ? 'The Wildfell Gazette is unfolded on the desk. Use its reading control to look closer, or the calendar to browse by date.' : 'The Wildfell Gazette is folded.';
  }
  gazetteButton.addEventListener('click', () => activateGazette('toggle'));
  gazettePrevious.addEventListener('click', () => activateGazette('previous'));
  gazetteNext.addEventListener('click', () => activateGazette('next'));
  function toggleDrawer(index) {
    if (!enabled) return;
    const drawer = desk.drawers[index]; drawer.open = !drawer.open;
    buttons[index].setAttribute('aria-expanded', String(drawer.open));
    buttons[index].setAttribute('aria-label', `${drawer.open ? 'Close' : 'Open'} ${names[index]} drawer`);
    status.textContent = `The ${names[index]} drawer is ${drawer.open ? 'open' : 'closed'}.`;
    invalidate();
  }
  function anchorFor(index) {
    const drawer = desk.drawers[index];
    return new THREE.Vector3(index === 1 ? -1.34 : drawer.x, -.93, 3.884 + drawer.group.position.z);
  }
  buttons.forEach((button, index) => {
    button.addEventListener('click', () => toggleDrawer(index));
    button.addEventListener('focus', () => {
      // Resolve this against the next frame's zoom and pan, since preceding
      // keyboard events may have changed them before the camera was rendered.
      focusedDrawer = index; invalidate();
    });
  });
  bookButtons.forEach(button => {
    button.addEventListener('click', () => activateBook(button.dataset.bookAction));
    button.addEventListener('focus', () => { focusedBook = button.dataset.bookAction; invalidate(); });
    button.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Escape'].includes(event.key)) return;
      event.preventDefault();
      activateBook(event.key === 'Escape' ? 'close' : event.key === 'ArrowRight' ? 'next' : 'previous');
    });
  });
  bookClose.addEventListener('click', () => activePublication === 'gazette' ? activateGazette('close') : activateBook('close'));
  bookRead.addEventListener('click', () => reading ? leaveReading() : enterReading(activePublication));
  zoomIn.addEventListener('click', () => setZoom(zoom * 1.25));
  zoomOut.addEventListener('click', () => setZoom(zoom / 1.25));
  viewReset.addEventListener('click', reset);
  viewToggle.addEventListener('click', () => { orbit.reset(); pan.set(0, 0); });
  canvas.addEventListener('contextmenu', event => { if (enabled) event.preventDefault(); });
  canvas.addEventListener('wheel', event => {
    if (!enabled) return;
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? size().height : 1);
    setZoom(zoom * Math.exp(-THREE.MathUtils.clamp(pixels, -250, 250) * .002), { x: event.clientX, y: event.clientY });
  }, { passive: false });
  function midpoint() {
    const points = [...pointers.values()];
    if (points.length === 1) return { x: points[0].x, y: points[0].y, span: 0 };
    return { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2,
      span: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) };
  }
  canvas.addEventListener('pointerdown', event => {
    if (!enabled || event.button < 0 || event.button > 2) return;
    if (event.button !== 0) event.preventDefault();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    const multi = pointers.size > 1;
    const mode = event.button === 1 ? 'zoom' :
      multi || event.button === 2 || event.shiftKey || reading ? 'pan' : 'orbit';
    const primary = event.button === 0 && !multi && !event.shiftKey;
    const doubleTap = primary && lastTap && event.timeStamp - lastTap.time < 340 &&
      Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 28;
    // Cancel the first page tap on the second press, before a slow rendered
    // frame or a held finger can let the single-tap timer turn that page.
    if (doubleTap) clearTimeout(pendingTap);
    if (!primary) clearTap();
    const start = midpoint();
    gesture = { mode, previous: start, start, moved: !primary, doubleTap, startedAt: event.timeStamp,
      target: primary ? hitTarget(event) : null };
  });
  canvas.addEventListener('pointermove', event => {
    if (!enabled) return;
    if (!pointers.has(event.pointerId)) {
      const target = hitTarget(event);
      room.classList.toggle('is-drawer-hover', event.pointerType !== 'touch' && target !== null && target !== 'book:busy');
      return;
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const point = midpoint(), previous = gesture.previous;
    if (!gesture.moved && Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) < 6) return;
    gesture.moved = true;
    clearTap();
    const rect = size(), dx = point.x - previous.x, dy = point.y - previous.y;
    if (gesture.mode === 'orbit') {
      const speed = 2 * Math.PI / Math.max(540, rect.height);
      orbit.rotate(-dx * speed, -dy * speed * .7);
    } else if (gesture.mode === 'zoom') {
      setZoom(zoom * Math.exp(-dy * .008), gesture.start);
    } else {
      const view = visible();
      pan.x -= dx / rect.width * view.x;
      pan.y += dy / rect.height * view.y;
      if (point.span > 0 && previous.span > 0) setZoom(zoom * point.span / previous.span, point);
      clampPan();
    }
    gesture.previous = point;
    room.classList.add('is-dragging'); invalidate();
  });
  function release(event, cancelled = false) {
    if (!pointers.has(event.pointerId)) return;
    const click = !cancelled && !gesture.moved && pointers.size === 1;
    const { target, doubleTap, startedAt } = gesture;
    pointers.delete(event.pointerId);
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (pointers.size) gesture = { mode: 'pan', previous: midpoint(), start: midpoint(), moved: true, target: null };
    else { gesture = null; room.classList.remove('is-dragging'); }
    if (click && target && hitTarget(event) === target) {
      if (target.startsWith('book:')) {
        if (doubleTap) {
          clearTap(); enterReading();
        } else {
          clearTap();
          const action = target.slice(5);
          if (book.motion.phase === 'closed') activateBook(action);
          else if (action !== 'busy') pendingTap = setTimeout(() => activateBook(action), 340);
          lastTap = { time: startedAt, x: event.clientX, y: event.clientY };
        }
      }
      else if (target.startsWith('gazette:')) { if (!reading) activateGazette('toggle'); }
      else if (target.startsWith('drawer:')) toggleDrawer(Number(target.slice(7)));
      else {
        clearTap();
        projects.find(project => project.id === target)?.link.click();
      }
    }
    if (cancelled) clearTap();
  }
  canvas.addEventListener('pointerup', event => release(event));
  canvas.addEventListener('dblclick', event => {
    if (!enabled || !lastTap || !hitTarget(event)?.startsWith('book:')) return;
    event.preventDefault(); clearTap(); enterReading();
  });
  canvas.addEventListener('pointercancel', event => release(event, true));
  canvas.addEventListener('lostpointercapture', event => release(event, true));
  canvas.addEventListener('pointerleave', () => room.classList.remove('is-drawer-hover'));
  canvas.addEventListener('keydown', event => {
    if (!enabled || event.ctrlKey || event.metaKey || event.altKey) return;
    if (activePublication === 'gazette' && gazette?.opened && ['Escape', 'Enter', ' ', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault(); activateGazette(event.key === 'ArrowLeft' ? 'previous' : event.key === 'ArrowRight' ? 'next' : 'close'); return;
    }
    if (event.key === 'Escape' || ['Enter', ' '].includes(event.key) ||
      (book.motion.opened && ['ArrowLeft', 'ArrowRight'].includes(event.key))) {
      event.preventDefault();
      activateBook(event.key === 'Escape' ? 'close' : event.key === 'ArrowLeft' ? 'previous' : event.key === 'ArrowRight' ? 'next' : 'toggle');
      return;
    }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', 'Home'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Home') reset();
    else if (['+', '=', '-'].includes(event.key)) setZoom(zoom * (event.key === '-' ? 1 / 1.25 : 1.25));
    else if (!reading && !event.shiftKey) {
      const step = Math.PI / 18;
      if (event.key === 'ArrowLeft') orbit.rotate(-step, 0);
      if (event.key === 'ArrowRight') orbit.rotate(step, 0);
      if (event.key === 'ArrowUp') orbit.rotate(0, -step);
      if (event.key === 'ArrowDown') orbit.rotate(0, step);
      invalidate();
    } else {
      if (event.key === 'ArrowLeft') pan.x -= .9;
      if (event.key === 'ArrowRight') pan.x += .9;
      if (event.key === 'ArrowUp') pan.y += .9;
      if (event.key === 'ArrowDown') pan.y -= .9;
      clampPan(); invalidate();
    }
  });
  return {
    get dragging() { return pointers.size > 0; },
    get reading() { return reading; },
    get readingPublication() { return reading ? reader : null; },
    setEnabled(value) {
      enabled = value; bookControls.hidden = !value; readingControls();
      canvas.tabIndex = value ? 0 : -1;
      if (!value) {
        clearTap();
        for (const id of pointers.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
        pointers.clear(); gesture = null;
        room.classList.remove('is-dragging', 'is-drawer-hover');
      }
    },
    applyCamera(target, direction, height, aspect, detail) {
      if (reading) {
        const rect = size();
        const usableHeight = Math.max(.55, 1 - 140 / rect.height);
        const object = readingObject();
        const viewHeight = Math.max(object.depth / usableHeight, object.width / (aspect * .90));
        frameCamera(camera, viewHeight, aspect);
        camera.clearViewOffset(); camera.zoom = zoom;
        direction.set(0, 1, 0);
        const up = new THREE.Vector3(0, 0, -1).applyQuaternion(object.group.quaternion);
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(object.group.quaternion);
        camera.up.copy(up); target.copy(object.group.position);
        // Include the tail of the bookmark below the book in the fitted spread.
        target.addScaledVector(up, -(object.centreOffset ?? 0));
        if (focusedBook !== null && reader === 'book') {
          const relative = book.anchor(focusedBook).sub(target), view = visible();
          if (Math.abs(relative.dot(right) - pan.x) > view.x * .40) pan.x = relative.dot(right);
          if (Math.abs(relative.dot(up) - pan.y) > view.y * .40) pan.y = relative.dot(up);
          focusedBook = null;
        }
        clampPan(); target.addScaledVector(right, pan.x).addScaledVector(up, pan.y - viewHeight * (50 / rect.height) / zoom);
        room.classList.toggle('is-pannable', limits().lengthSq() > .01);
        return;
      }
      orbit.apply(direction);
      if (focusedDrawer !== null && (direction.z < .4 || direction.y > .9)) {
        // Bring the knobs back into view for keyboard users looking at
        // the rear panels or straight down through the desktop.
        orbit.faceDrawers();
        orbit.apply(direction);
      }
      // Only a manual orbit should widen the lens to reveal the window.
      // Switching to the drawer preset already animates its own framing.
      const fitted = orbit.custom ? overviewHeight(camera, target, direction, height) : height;
      // On a short landscape screen the right knob can travel behind
      // the controls. Keep the top edge fixed and make room below it as
      // the drawer slides out, without disturbing a manual camera view.
      const drawer = desk.drawers[2];
      const extension = drawer.group.position.z / drawer.travel;
      const clearance = !orbit.custom && aspect > 1 && zoom === 1
        ? THREE.MathUtils.clamp((112 / canvas.clientHeight - .12) / .88, 0, .3) * extension * (1 - detail)
        : 0;
      frameCamera(camera, THREE.MathUtils.lerp(fitted, height, detail) / (1 - clearance), aspect);
      camera.up.set(0, 1, 0);
      zoom = Math.max(minimumZoom(), zoom);
      updateZoomControls();
      camera.zoom = zoom; clampPan();
      const view = visible();
      const right = new THREE.Vector3().crossVectors(camera.up, direction).normalize();
      const up = new THREE.Vector3().crossVectors(direction, right);
      // Project anchors onto the focus plane before measuring their distance
      // to an edge. A drawer knob is considerably nearer than a book spine.
      function reveal(point, marginX, marginY) {
        const relative = point.sub(target);
        const scale = camera.focus / (camera.focus - relative.dot(direction));
        const x = relative.dot(right) * scale, y = relative.dot(up) * scale;
        if (Math.abs(x - pan.x) > view.x * marginX) pan.x = x;
        if (Math.abs(y - pan.y) > view.y * marginY) pan.y = y;
        clampPan();
      }
      if (focusedProject) { reveal(focusedProject.anchor(), .40, .36); focusedProject = null; }
      if (focusedDrawer !== null) { reveal(anchorFor(focusedDrawer), .425, .40); focusedDrawer = null; }
      if (focusedBook !== null) { reveal(book.anchor(focusedBook), .425, .40); focusedBook = null; }
      // Shift the sensor so the point under a pinch or wheel stays fixed
      // at every depth, even where the desk meets the background.
      camera.setViewOffset(view.x, view.y, pan.x, -pan.y + clearance * view.y / 2, view.x, view.y);
      room.classList.toggle('is-pannable', limits().lengthSq() > .01);
    },
    animateDrawers(delta, reducedMotion) {
      let changed = false, unsettled = false;
      const factor = reducedMotion ? 1 : 1 - Math.exp(-delta * 10);
      for (const drawer of desk.drawers) {
        const target = drawer.open ? drawer.travel : 0, previous = drawer.group.position.z;
        let next = THREE.MathUtils.lerp(previous, target, factor);
        if (Math.abs(next - target) < .001) next = target;
        drawer.group.position.z = next;
        changed ||= next !== previous; unsettled ||= next !== target;
      }
      return { changed, unsettled };
    },
    projectButtons() {
      const rect = size();
      buttons.forEach((button, index) => {
        const point = anchorFor(index).project(camera);
        // Keep invisible keyboard targets inside the viewport. Otherwise Tab
        // can scroll the entire clipped room before focus recenters the camera.
        button.style.left = `${THREE.MathUtils.clamp((point.x + 1) * rect.width / 2, 26, rect.width - 26)}px`;
        button.style.top = `${THREE.MathUtils.clamp((1 - point.y) * rect.height / 2, 26, rect.height - 26)}px`;
      });
      if (!reading) {
        for (const { model, link, span, offset, touch } of projects) {
          const point = model.anchor();
          const diameter = span * model.group.scale.x * rect.height * projectedScale(camera, point);
          point.project(camera);
          touch.set((point.x + 1) * rect.width / 2, (1 - point.y) * rect.height / 2 + diameter * offset);
          link.style.setProperty('--project-x', `${THREE.MathUtils.clamp(touch.x, 0, rect.width)}px`);
          link.style.setProperty('--project-y', `${touch.y}px`);
          link.style.setProperty('--diameter', `${diameter}px`);
        }
      }
      const { motion } = book;
      if (motion.phase !== lastBookPhase || motion.page !== lastBookPage) {
        if (motion.phase === 'open') {
          status.textContent = `The book is open. ${motion.page} of ${motion.leafCount} leaves turned. Use the left and right pages or arrow keys to turn pages. ${reading ? 'Escape returns to the desk.' : 'Double-click for full-screen reading, or press Escape to close.'}`;
          transcript.replaceChildren();
          for (const index of [motion.page * 2 - 1, motion.page * 2]) {
            if (!book.pages[index]?.text) continue;
            const section = document.createElement('section'); section.setAttribute('aria-label', `Page ${index + 1}`);
            for (const text of book.pages[index].text.split('\n\n')) {
              const p = document.createElement('p'); p.textContent = text; section.append(p);
            }
            transcript.append(section);
          }
        }
        if (motion.phase === 'closed') status.textContent = 'The Tenant of Wildfell Hall is closed.';
        lastBookPhase = motion.phase; lastBookPage = motion.page;
      }
      room.dataset.bookOpen = String(motion.opened);
      room.dataset.bookPage = String(motion.page); room.dataset.bookPhase = motion.phase;
      room.dataset.bookLeaves = String(motion.leafCount);
      transcript.hidden = !motion.opened || (reading && reader !== 'book');
      bookControls.setAttribute('aria-busy', String(motion.busy));
      const newspaperActive = activePublication === 'gazette' && gazette?.opened;
      const openPublication = newspaperActive || motion.opened;
      bookClose.hidden = bookRead.hidden = !openPublication;
      bookClose.setAttribute('aria-label', newspaperActive ? 'Fold Gazette' : 'Close book');
      const current = newspaperActive ? 'gazette' : 'book';
      if (toolbarPublication !== current) {
        bookClose.innerHTML = newspaperActive ? newspaperIcon : bookCloseIcon;
        bookRead.innerHTML = newspaperActive ? newspaperIcon.replace('</svg>', '<path d="M3 10V2h8m10 0h8v8M3 22v8h8m10 0h8v-8"/></svg>') : bookReadIcon;
        toolbarPublication = current;
      }
      bookRead.setAttribute('aria-label', reading ? 'Return to desk' : newspaperActive ? 'Read Gazette full screen' : 'Read book full screen');
      viewToggle.hidden = openPublication;
      gazetteTools.hidden = gazette ? !newspaperActive : false;
      if (gazette) {
        room.dataset.gazetteOpen = String(gazette.opened); room.dataset.gazettePhase = gazette.phase;
        room.dataset.gazettePage = String(gazette.page); room.dataset.gazetteDate = gazette.issue.date;
        room.dataset.gazettePages = String(gazette.pageCount);
        gazetteButton.setAttribute('aria-expanded', String(gazette.opened));
        gazetteButton.setAttribute('aria-label', gazette.opened ? 'Fold Wildfell Gazette' : 'Unfold Wildfell Gazette');
        gazettePrevious.disabled = gazette.page === 0; gazetteNext.disabled = gazette.page >= gazette.pageCount - 1;
        document.querySelector('#gazette-transcript').hidden = !newspaperActive;
        const point = gazette.anchor().project(camera);
        gazetteButton.style.left = `${THREE.MathUtils.clamp((point.x + 1) * rect.width / 2, 26, rect.width - 26)}px`;
        gazetteButton.style.top = `${THREE.MathUtils.clamp((1 - point.y) * rect.height / 2, 26, rect.height - 26)}px`;
      }
      bookButtons.forEach(button => {
        const action = button.dataset.bookAction;
        button.hidden = action !== 'toggle' && !motion.opened;
        button.disabled = action !== 'toggle' && (motion.busy || (action === 'next' ? motion.page >= motion.leafCount : motion.page === 0));
        if (action === 'toggle') {
          button.setAttribute('aria-expanded', String(motion.opened));
          button.setAttribute('aria-label', `${motion.opened ? 'Close' : 'Open'} The Tenant of Wildfell Hall`);
        }
        const point = book.anchor(action).project(camera);
        button.style.left = `${THREE.MathUtils.clamp((point.x + 1) * rect.width / 2, 26, rect.width - 26)}px`;
        button.style.top = `${THREE.MathUtils.clamp((1 - point.y) * rect.height / 2, 26, rect.height - 26)}px`;
      });
    },
  };
}
