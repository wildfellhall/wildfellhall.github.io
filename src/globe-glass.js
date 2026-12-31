import * as THREE from 'three';
import { glassFinish } from './globe-finishes.js';
import { randomSequence } from './globe-workshop.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Glass is the last surface along the camera ray. Leave it out of the opaque
// geometry, shadow and ambient-occlusion passes. The actual room and furniture
// underneath have already been drawn with the desk camera when this runs.
export const GLASS_LAYER = 1;

export function createGlass() {
  const { variation, seeds, crystals } = glassFinish(randomSequence(1897));
  const material = new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false, blending: THREE.NoBlending,
    uniforms: {
      crystals: { value: crystals }, variation: { value: variation }, seeds: { value: seeds },
      backgroundColor: { value: null }, backgroundDepth: { value: null },
      clip: { value: new THREE.Vector2() }, dusk: { value: 0 },
    },
    vertexShader: `
      #include <common>
      varying vec3 eyeNormal, viewRay;
      varying vec2 radiusUV, surfaceUV;
      varying vec3 localPoint;
      varying float radius;
      void main() {
        eyeNormal = normalize(normalMatrix * normal);
        localPoint = position; surfaceUV = uv;
        radius = length(modelMatrix[0].xyz);
        vec4 eye = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * eye;
        viewRay = isPerspectiveMatrix(projectionMatrix) ? eye.xyz : vec3(0.,0.,-1.);
        radiusUV = .5 * radius * vec2(projectionMatrix[0][0],projectionMatrix[1][1]) / gl_Position.w;
      }`,
    fragmentShader: `
      #include <common>
      uniform sampler2D backgroundColor, backgroundDepth, variation, seeds, crystals;
      uniform vec2 clip;
      uniform float dusk;
      float viewDepth(float z) {
        return clip.x == 0. ? z * clip.y : clip.x * clip.y / mix(clip.y, clip.x, z);
      }
      varying vec3 eyeNormal, viewRay;
      varying vec2 radiusUV, surfaceUV;
      varying vec3 localPoint;
      varying float radius;

      // Sample the crystal field in the tangent planes of the shell. The
      // pattern stays fixed to the glass as the camera changes elevation,
      // without the pinching of longitude lines at the crown.
      vec2 frostAt(vec3 p) {
        vec3 weight = pow(abs(p),vec3(6.));
        weight /= dot(weight,vec3(1.));
        p *= .44;
        return weight.x * texture2D(crystals,p.zy+vec2(.33,.51)).rg +
               weight.y * texture2D(crystals,p.xz+vec2(.12,.34)).rg +
               weight.z * texture2D(crystals,p.xy+vec2(.66,.88)).rg;
      }

      // The casement is fixed in the room, in the direction of the broad
      // window lights. Its reflection slides around the bowl as the eye lowers.
      float casement(vec3 ray, vec3 axis, float inset) {
        vec3 right = normalize(cross(vec3(0.,1.,0.),axis));
        vec3 up = cross(axis,right);
        vec2 p = vec2(dot(ray,right),dot(ray,up)) / max(.01,dot(axis,ray));
        p.x += inset;
        vec2 edge = 1. - smoothstep(vec2(.275,.45),vec2(.327,.51),abs(p));
        float bars = smoothstep(.012,.041,abs(p.x)) * smoothstep(.009,.03,abs(abs(p.y)-.18));
        return edge.x * edge.y * (.13 + .87*bars);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / vec2(textureSize(backgroundColor,0));
        float behind = (viewDepth(texture2D(backgroundDepth,uv).r)-viewDepth(gl_FragCoord.z))/radius;
        if (behind < -.002) discard;
        vec3 point = normalize(localPoint);
        vec2 st = point.xy + vec2(.43,-.36)*point.z;
        vec3 broad = texture2D(variation,st*.83).rgb;
        vec3 fine = texture2D(variation,st*3.56+vec2(.19,.08)).rgb;
        vec3 marks = texture2D(seeds,surfaceUV).rgb;
        vec2 ripple = vec2(broad.g,texture2D(variation,st.yx*.95).g)-.5;
        vec2 irregular = .034*ripple + .009*(fine.rg-.5);
        vec3 n = normalize(eyeNormal + vec3(irregular,0.));
        vec3 incident = normalize(viewRay);
        float mu = clamp(dot(n,-incident),0.,1.);
        float seal = 1.-smoothstep(-.71,-.41,point.y);
        // Patches build up at the brass seal and on the cold shoulders.
        // A glancing ray passes through more of this thin, broken layer.
        vec2 ice = frostAt(point);
        float fog = .62*broad.r + .29*fine.r + .09*fine.b;
        float marginIce = 1.-smoothstep(.22,.765,mu + .29*(.51-fog));
        float crown = .38*smoothstep(.68,1.,point.y)*(1.-smoothstep(.47,.92,mu));
        float cold = max(seal,max(marginIce,crown))*smoothstep(.045,.24,mu);
        float lace = cold*(.47 + .85*smoothstep(.32,.68,fog));
        float rime = clamp(ice.r*lace*1.87 + cold*cold*smoothstep(.36,.72,fog)*.55,0.,1.);
        float facets = ice.g*lace;
        n = normalize(n + vec3(rime*(fine.gb-.5)*.085,0.));
        vec3 refracted = refract(incident,n,1./1.333);
        // Use the half chord of the liquid for a continuous lens, including
        // across hard depth changes at the edges of the books and curtain.
        vec2 shift = radiusUV * (refracted.xy - incident.xy) * (.39*mu + .027 + .027*(broad.g-.5));
        shift += radiusUV*(irregular*.38 + .009*(fine.gr-.5))*(1.08-.67*mu);
        // A small trapped air pocket follows gravity. Project the circular
        // waterline at the inside pole into the camera. The
        // curled edge of the meniscus refracts more strongly than its centre.
        vec2 cap = eyeNormal.xy - .964*viewMatrix[1].xy;
        cap.y /= max(.16,viewMatrix[1].z);
        float air = length(cap) + irregular.y*.063;
        float aa = max(.001,fwidth(air));
        float meniscus = 1.-smoothstep(.002,.008+aa,abs(air-.064));
        float pocket = 1.-smoothstep(.062-aa,.066+aa,air);
        shift = mix(shift,shift*.81-.38*radiusUV*cap*meniscus,pocket);
        vec4 through = texture2D(backgroundColor,uv+shift);
        float edge = 1.-mu;
        through.r = texture2D(backgroundColor,uv+shift*(1.-.067*edge)).r;
        through.b = texture2D(backgroundColor,uv+shift*(1.+.067*edge)).b;

        // Microscopically rough ice scatters the transmitted scene over
        // a small cone. Keep clear areas of the lens perfectly in focus.
        if (rime > .025) {
          vec2 q = uv + shift;
          vec2 blur = radiusUV * (.004 + .021*rime);
          vec4 scatter = texture2D(backgroundColor,q+blur*vec2(.28,.94))
                       + texture2D(backgroundColor,q+blur*vec2(-.88,.29))
                       + texture2D(backgroundColor,q+blur*vec2(-.19,-.81))
                       + texture2D(backgroundColor,q+blur*vec2(.76,-.34));
          through = mix(through,scatter*.25,.82*rime);
        }

        // A short, nearly neutral path through the liquid preserves the
        // pigments on the miniature. Most of the tint is in the glass wall.
        float column = min(2.*mu,max(0.,behind));
        through.rgb *= exp(-vec3(.06,.071,.086)*column);
        vec3 ray = inverseTransformDirection(reflect(incident,n),viewMatrix);
        vec3 windowAxis = normalize(vec3(-1.,.36,-.26));
        float panes = casement(ray,windowAxis,0.) + .19*casement(ray,windowAxis,.071);
        float glow = pow(max(dot(ray,windowAxis),0.),7.);
        float opposite = pow(max(0.,dot(ray,normalize(vec3(.85,.27,-.47)))),44.);
        vec3 sun = mix(vec3(1.,.89,.72),vec3(1.,.61,.34),dusk);
        vec3 ceiling = mix(vec3(.09,.066,.051),vec3(.78,.7,.59),smoothstep(.1,.85,ray.y));
        // A downward ray can catch the wood, brass and leather outside the
        // globe. Project its intersection with the writing surface back into
        // the actual desk buffer, fading to ambient light off screen.
        vec3 worldNormal = inverseTransformDirection(n,viewMatrix);
        float distanceToDesk = (worldNormal.y+1.255)/max(.01,-ray.y);
        vec2 bounce = uv + radiusUV*distanceToDesk*(mat3(viewMatrix)*ray).xy;
        vec2 margin = min(bounce,1.-bounce);
        float weight = smoothstep(.0,.06,min(margin.x,margin.y)) *
          smoothstep(1.05,1.3,length(n.xy+(bounce-uv)/radiusUV));
        vec4 desk = texture2D(backgroundColor,bounce);
        vec3 ground = mix(vec3(.56,.47,.36),desk.rgb,.74*weight*desk.a);
        vec3 reflected = mix(ground,ceiling,smoothstep(-.38,.03,ray.y));
        reflected *= 1.-.29*dusk;
        reflected += sun*(11.2*panes + 1.55*glow + 6.1*opposite);
        float fresnel = .043 + .957*pow(edge,5.);
        // The second boundary of the glass catches a narrow return of the
        // window at a grazing angle. The longer path through the rolled
        // rim brings out the honey tint of the glass.
        float thickness = mu + .044*(broad.r-.5) + .026*(fine.g-.5);
        float lip = exp(-pow(abs(thickness-.251)*34.,2.));
        float band = exp(-pow(abs(thickness-.42)*24.,2.));
        float returnLight = lip*(.13+.87*abs(dot(n.xy,vec2(-.8,.6)))) +
          band*smoothstep(.36,.94,dot(n.xy,vec2(.6,.8)));
        vec3 absorb = exp(-vec3(.039,.114,.218)*(.18+edge*edge*6.6));
        float reflection = clamp(fresnel+.16*edge*edge+.12*returnLight,0.,1.);
        vec3 color = through.rgb * absorb * (1.-reflection) + reflected * reflection;
        // The thick rolled lip reflects the shadowed inside of the collar.
        float rim = 1.-smoothstep(.08,.49,thickness);
        float ring = exp(-pow(abs(thickness-.32)*25.,2.));
        color = mix(color,vec3(.112,.065,.031),rim*.87);
        color *= 1.-.47*ring;
        color += sun * (returnLight * .75 + .15*exp(-pow(abs(thickness-.14)*36.,2.)));
        // Alkali weathering is strongest at the puttied joint and where
        // the camera looks along the wall through a long path of old glass.
        float deposit = .53*broad.r + .37*fine.r + .1*fine.b;
        float bloom = smoothstep(.41,.74,deposit);
        float haze = (.036 + .39*edge*edge + .42*seal)*(.22 + 1.58*bloom);
        float grain = smoothstep(.74,.95,fine.b)*smoothstep(.42,.65,deposit);
        float dust = (.035 + .39*edge + .26*seal)*grain;
        float scuff = marks.g*(.102+.41*edge+.33*glow);
        vec3 tint = mix(vec3(.76,.61,.46),vec3(.97,.82,.61),broad.r);
        color *= 1.-min(.76,.48*marks.b + haze*.69 + .42*dust);
        color += tint*(haze + dust)*(.62+.47*glow) + sun*(1.12*marks.r+scuff);
        // Ivory frost picks up the light of the desk and the brass collar.
        float light = .5+.5*dot(n,normalize(vec3(-.7,.86,.41)));
        vec3 iceColor = mix(vec3(.405,.306,.204),vec3(1.18,1.055,.86),light);
        iceColor *= mix(vec3(1.),vec3(.96,.84,.74),dusk);
        float frostAlpha = clamp(.68*rime+.22*facets,0.,.94);
        color = mix(color,iceColor,frostAlpha);
        float glint = clamp(dFdy(ice.r)-dFdx(ice.r),-1.,1.);
        color *= 1. - max(-glint,0.)*.21*lace;
        color += ((.11+.64*light+.36*glow)*facets+.24*max(glint,0.)*lace)*sun;
        float sparkle = smoothstep(.01,.06,cap.y-cap.x*.4);
        color *= 1.-meniscus*.35;
        color += sun*(.044*pocket+meniscus*(.031+.68*sparkle));
        float alpha = mix(through.a,1.,min(1.,frostAlpha+.1*facets+reflection+.11+.048*pocket+.26*meniscus+.48*panes+.38*returnLight
          + .67*rim + haze + dust + scuff + marks.r + .49*marks.b));
        gl_FragColor = vec4(color / max(alpha,.001),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb *= alpha;
      }`,
  });
  // The lower segment disappears into the brass collar.
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 112, 72, 0, 2*Math.PI, 0, Math.acos(-.714)), material);
  shell.name = 'blown-crystal'; shell.layers.set(GLASS_LAYER);
  return shell;
}

export class GlassOutputPass extends OutputPass {
  constructor(camera, shell, depth) {
    super();
    this.camera = camera; this.shell = shell; this.depth = depth;
  }

  render(renderer, write, read) {
    super.render(renderer, write, read);
    const { camera, shell } = this;
    for (let part = shell; part; part = part.parent) if (!part.visible) return;
    const uniforms = shell.material.uniforms;
    uniforms.backgroundColor.value = read.texture;
    uniforms.backgroundDepth.value = this.depth ?? read.depthTexture;
    uniforms.clip.value.set(camera.isPerspectiveCamera ? camera.near : 0, camera.far);
    const mask = camera.layers.mask, clear = renderer.autoClear;
    renderer.autoClear = false; camera.layers.set(GLASS_LAYER);
    try {
      renderer.render(shell, camera);
    } finally {
      camera.layers.mask = mask; renderer.autoClear = clear;
    }
  }
}
