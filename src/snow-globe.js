import * as THREE from 'three';
import { projectedScale } from './desk-camera.js';
import { palette, randomSequence } from './globe-workshop.js';
import { createStudy } from './globe-study.js';
import { createPlinth, FOOT } from './globe-base.js';
import { createGlass, GlassOutputPass, GLASS_LAYER } from './globe-glass.js';

function snow(group, halo) {
  const random = randomSequence(8132), positions = [], sizes = [];
  for (let i = 0; i < 680; i++) {
    const a = random() * Math.PI * 2, r = Math.sqrt(random()) * .931;
    positions.push(Math.cos(a) * r, random(), Math.sin(a) * r);
    sizes.push(.0035 + .019 * random() ** 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('diameter', new THREE.Float32BufferAttribute(sizes, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, pixels: { value: 1 } },
    vertexShader: `
      attribute float diameter;
      uniform float time, pixels;
      varying float spin, brightness, glint;
      void main() {
        // Rotate within a cylindrical shell so even the outermost particles
        // stay inside the bowl. Coarser chips sink first through the water.
        float r = length(position.xz);
        float top = sqrt(.927-r*r);
        float bed = -.54+.078*smoothstep(.39,.59,r);
        float bottom = max(bed,-top);
        float seed = position.x*173. + position.z*37.;
        float travel = time*(.031+diameter*8.);
        float drift = .045*sin(4.*time+seed)*sin(.7854*time);
        float h = max(bottom,mix(bottom,top,position.y)-travel + drift);
        float swirl = time*(.35+.15*position.y+.08*sin(seed)) + .19*sin(2.*time+seed);
        vec2 p = mat2(cos(swirl),sin(swirl),-sin(swirl),cos(swirl)) * position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x,h,p.y,1.);
        // At phone scale many flakes share one pixel. Fade their coverage
        // instead of giving every speck the brightness of a full chip.
        float size = diameter * pixels * 1.68;
        gl_PointSize = max(1.4, size);
        float coverage = mix(smoothstep(.12,1.26,size),1.,smoothstep(36.,67.,pixels));
        spin = seed+time*(1.9+3.*position.y);
        glint = pow(abs(sin(spin*.61)),16.);
        brightness = coverage*(.49+.4*abs(cos(spin)))*smoothstep(0.,.052,h-bottom);
      }`,
    fragmentShader: `
      varying float spin, brightness, glint;
      void main() {
        vec2 q = gl_PointCoord-.5;
        q = mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*q;
        q.y *= 1.15 + .48*abs(sin(spin*.73));
        float d = max(abs(q.x)*.866+abs(q.y)*.5,abs(q.y));
        float opacity = 1.-smoothstep(.16,.45,d);
        vec3 mica = mix(vec3(1.76,1.66,1.52),vec3(3.5,2.92,2.08),glint);
        gl_FragColor = vec4(mica, opacity * brightness);
      }`,
  });
  const flakes = new THREE.Points(geometry, material); flakes.frustumCulled = false;
  flakes.name = 'pupitre-snowflakes';
  flakes.onBeforeRender = (renderer, scene, camera) => {
    const target = renderer.getRenderTarget();
    material.uniforms.pixels.value = target.height * projectedScale(camera, group.getWorldPosition(new THREE.Vector3())) * group.scale.x;
  };
  halo.onBeforeRender = (renderer, scene, camera) => {
    const target = renderer.getRenderTarget();
    halo.material.size = .56 * target.height * projectedScale(camera, group.getWorldPosition(new THREE.Vector3())) * group.scale.x / renderer.getPixelRatio();
  };
  group.add(flakes);
  return material.uniforms.time;
}

// The window shadow maps resolve the room and the turned foot. At this scale
// the small gap under its overhanging lip and the arc of transmitted light
// are narrower than their penumbra. Evaluate those on the actual wood grain.
function shadeContact(material, footprint) {
  const wood = material.onBeforeCompile;
  material.onBeforeCompile = shader => {
    wood(shader);
    shader.uniforms.globeFoot = { value: footprint };
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      uniform vec3 globeFoot;
    `).replace('#include <opaque_fragment>', `
      if (globeFoot.z > 0.) {
        vec2 p = (vWoodPosition.xz-globeFoot.xy)/globeFoot.z;
        float r = length(p);
        float contact = .64*(1.-smoothstep(.76,.95,r))+.23*(1.-smoothstep(.78,1.22,r));
        vec2 sun = normalize(vec2(1.,-.727));
        vec2 q = vec2(dot(p,sun),dot(p,vec2(-sun.y,sun.x)));
        float shadow = length(vec2((q.x-1.34)*.72,q.y));
        float falloff = 1.-smoothstep(.78,1.19,shadow);
        float caustic = exp(-pow(abs(shadow-.78)*8.,2.))*smoothstep(1.15,2.45,q.x);
        outgoingLight *= (1.-contact)*(1.-.21*falloff);
        outgoingLight += vec3(.35,.27,.17)*caustic;
      }
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey = () => 'ivory-wood-with-crystal-foot';
}

export function createSnowGlobe(desktop) {
  const group = new THREE.Group(), finishes = palette();
  const footprint = new THREE.Vector3();
  if (desktop) shadeContact(desktop, footprint);
  group.name = 'pupitre-snow-globe';
  group.userData.globePick = true;
  const { room, lamp, halo } = createStudy(finishes);
  const shell = createGlass(), base = createPlinth(finishes), time = snow(group, halo);
  group.add(base, room, shell);
  return {
    group, study: room, glassLayer: GLASS_LAYER,
    output: (camera, depth) => new GlassOutputPass(camera, shell, depth),
    anchor: () => group.getWorldPosition(new THREE.Vector3()),
    place(viewWidth, portrait, detail) {
      // Keep the base centred in its original corner, including on phones.
      const cornerRadius = portrait ? THREE.MathUtils.clamp((viewWidth / 2 - 1.83) / 2, .39, .67) : .835;
      const scale = .8 * cornerRadius;
      const limit = viewWidth / 2;
      const x = portrait ? Math.min(3.35, limit - cornerRadius - .13)
        : Math.min(5.36, limit * .82 - cornerRadius - .32);
      const z = portrait ? -2.85 + detail * .62 : 2.42;
      const changed = group.position.x !== x || group.position.z !== z || group.scale.x !== scale;
      if (!changed) return false;
      group.position.set(x, FOOT * scale, z);
      group.rotation.y = -.255;
      group.scale.setScalar(scale);
      group.updateMatrixWorld(true);
      return true;
    },
    update(dusk, seconds = 0, reading = false) {
      const { x, z } = group.position;
      footprint.set(x, z, group.visible && !reading ? group.scale.x : 0);
      shell.material.uniforms.dusk.value = dusk;
      time.value = seconds;
      // Three scales the position of a child light but not its radiance or range.
      lamp.distance = .79 * group.scale.x;
      lamp.intensity = (.179 + .064 * dusk) * group.scale.x ** 2;
    },
  };
}
