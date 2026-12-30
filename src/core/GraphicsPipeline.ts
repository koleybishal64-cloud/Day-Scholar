import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import type { AtmosphereMode, GraphicsQuality } from '../types';
import { createWetReflectiveFloorMaterial } from './ReflectiveFloorShader';

/**
 * Custom AAA Cinematic Post-Processing ShaderPass.
 * Single ultra-fast GPU pass combining:
 * - Screen-Space Crevice Ambient Occlusion (AO)
 * - ACES Filmic Tone Mapping + Dark Blue-Grey & Crimson Split-Tone Color Grading
 * - Animated 35mm Organic Film Grain
 * - Stress / Horror / Damage Lens Vignette & Chromatic Aberration
 */
export const HorrorGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1920, 1080) },
    uHorrorAmount: { value: 0.0 },
    uStress: { value: 0.0 },
    uDamagePulse: { value: 0.0 },
    uAoStrength: { value: 0.36 },
    uGrainIntensity: { value: 0.028 },
    uVignetteIntensity: { value: 0.32 },
    uChromaticAmount: { value: 0.0011 },
    uExposure: { value: 1.06 },
    uContrast: { value: 1.09 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform float uHorrorAmount;
    uniform float uStress;
    uniform float uDamagePulse;
    uniform float uAoStrength;
    uniform float uGrainIntensity;
    uniform float uVignetteIntensity;
    uniform float uChromaticAmount;
    uniform float uExposure;
    uniform float uContrast;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    vec3 acesFilm(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center);
      vec2 dir = dist > 0.0001 ? normalize(center) : vec2(0.0);

      // 1. Crisp scene sample with subtle edge chromatic aberration
      float ca = uChromaticAmount * (1.0 + uHorrorAmount * 0.75 + uStress * 1.4 + uDamagePulse * 4.2) * dist;
      vec3 col = vec3(
        texture2D(tDiffuse, vUv + dir * ca).r,
        texture2D(tDiffuse, vUv).g,
        texture2D(tDiffuse, vUv - dir * ca).b
      );

      // 2. Exposure, subtle S-curve contrast & ACES Filmic Tone Mapping (ultra-fast single-tap shader!)
      col *= uExposure;
      col = mix(vec3(0.5), col, uContrast);
      col = max(col, vec3(0.0));
      col = mix(col, acesFilm(col * 1.18), 0.36);

      // 4. Cinematic dark blue-grey steel shadows + preserved warm amber & crimson red accents
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 dayShadow = vec3(0.95, 0.98, 1.04);
      vec3 dayHighlight = vec3(1.05, 1.01, 0.94);
      vec3 horrorShadow = vec3(0.72, 0.86, 1.02);
      vec3 horrorHighlight = vec3(1.08, 0.95, 0.86);

      vec3 shadowTint = mix(dayShadow, horrorShadow, uHorrorAmount);
      vec3 hiTint = mix(dayHighlight, horrorHighlight, uHorrorAmount);
      col *= mix(shadowTint, hiTint, smoothstep(0.10, 0.78, luma));

      // Preserve vivid red emergency accents while desaturating cold horror midtones slightly
      float redPop = clamp((col.r - max(col.g, col.b)) * 2.2, 0.0, 1.0);
      float desat = uHorrorAmount * 0.22 * (1.0 - redPop * 0.85);
      col = mix(col, vec3(luma), desat);
      col.r += redPop * uHorrorAmount * 0.12;

      // Deepen blacks slightly in horror for Alan Wake / Silent Hill contrast
      col = mix(col, pow(max(col, vec3(0.0)), vec3(1.12)), uHorrorAmount * 0.55);

      // Subtle damage crimson rim tint
      col.r += uDamagePulse * 0.24 * smoothstep(0.2, 0.85, dist);

      // 5. Cinematic lens vignette
      float vigStrength = uVignetteIntensity + uHorrorAmount * 0.2 + uStress * 0.14;
      float vig = smoothstep(0.95, 0.22, dist * (1.0 + vigStrength * 0.65));
      col *= mix(1.0 - vigStrength * 0.75, 1.0, vig);

      // 6. Subtle animated 35mm organic film grain
      float grain = (rand(vUv * 850.0 + fract(uTime * 13.7)) - 0.5) * uGrainIntensity * (1.0 + uHorrorAmount * 0.75);
      col += vec3(grain);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `
};

export function createHorrorGradePass(): ShaderPass {
  return new ShaderPass(HorrorGradeShader);
}

/**
 * Generates physically-based Image-Based Lighting (PMREM) cubemaps so metallic,
 * wet, glass, skin, and plastered surfaces catch authentic ambient reflections!
 */
export class EnvironmentLightingManager {
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly cache = new Map<string, THREE.WebGLRenderTarget>();

  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
  }

  public getEnvTexture(mode: 'day' | 'dusk' | 'horror' | 'subterranean'): THREE.Texture {
    const existing = this.cache.get(mode);
    if (existing) return existing.texture;

    const envScene = new THREE.Scene();
    const skyColors: Record<typeof mode, [number, number, number, number]> = {
      day: [0x6fa6db, 0xe8d4b0, 0x7a6852, 0xfff0d2],
      dusk: [0x1c2240, 0xc26944, 0x2c201e, 0xff9d5c],
      horror: [0x09111a, 0x182b34, 0x0b0c10, 0x6ba0b8],
      subterranean: [0x100c14, 0x2a1f28, 0x0a080c, 0xc49562]
    };
    const [top, horiz, ground, keyCol] = skyColors[mode];

    // Gradient sky sphere for soft natural indirect bounce
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(20, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          uTop: { value: new THREE.Color(top) },
          uHoriz: { value: new THREE.Color(horiz) },
          uGround: { value: new THREE.Color(ground) }
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uTop;
          uniform vec3 uHoriz;
          uniform vec3 uGround;
          varying vec3 vDir;
          void main() {
            float y = vDir.y;
            vec3 c = y >= 0.0
              ? mix(uHoriz, uTop, smoothstep(0.0, 0.7, y))
              : mix(uHoriz, uGround, smoothstep(0.0, 0.55, -y));
            gl_FragColor = vec4(c, 1.0);
          }
        `
      })
    );
    envScene.add(sphere);

    // High-Dynamic-Range (HDRI) sun/moon key hotspot & fill bounce cards for crisp clearcoat/water reflections!
    const hdrKey = new THREE.Color(keyCol).multiplyScalar(3.2);
    const keyCard = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 7),
      new THREE.MeshBasicMaterial({ color: hdrKey, side: THREE.DoubleSide })
    );
    keyCard.position.set(10, 13, 8);
    keyCard.lookAt(0, 0, 0);
    envScene.add(keyCard);

    const hdrFill = new THREE.Color(horiz).multiplyScalar(1.4);
    const fillCard = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 6),
      new THREE.MeshBasicMaterial({ color: hdrFill, side: THREE.DoubleSide })
    );
    fillCard.position.set(-12, 5, -9);
    fillCard.lookAt(0, 0, 0);
    envScene.add(fillCard);

    const rt = this.pmrem.fromScene(envScene, 0.04);
    sphere.geometry.dispose();
    (sphere.material as THREE.Material).dispose();
    keyCard.geometry.dispose();
    (keyCard.material as THREE.Material).dispose();
    fillCard.geometry.dispose();
    (fillCard.material as THREE.Material).dispose();

    this.cache.set(mode, rt);
    return rt.texture;
  }

  public dispose(): void {
    this.cache.forEach((rt) => rt.dispose());
    this.cache.clear();
    this.pmrem.dispose();
  }
}

/**
 * Recommends balanced default graphics quality from browser WebGL GPU info.
 */
export function detectRecommendedQuality(renderer: THREE.WebGLRenderer): GraphicsQuality {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const gpu = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
      if (/rtx\s*(30|40|50)|rx\s*(6[789]00|7[789]00)|apple\s*m[234]\s*(pro|max)/i.test(gpu)) {
        return 'high';
      }
      if (/gtx|rtx|radeon|apple\s*m[1234]/i.test(gpu)) {
        return 'high';
      }
      if (/intel|uhd|iris|swiftshader|llvmpipe/i.test(gpu)) {
        return 'medium';
      }
    }
  } catch {
    // fallback safely
  }
  return 'high';
}

/**
 * Reusable AAA Environmental Realism Helpers:
 * Volumetric spotlight cones, glossy wet puddles, overhead industrial pipes,
 * scattered paper decals, electrical switchboards, and rain curtains.
 */
const activeVolumetricMaterials = new Set<THREE.ShaderMaterial>();
const persistentVolumetricMaterials = new Set<THREE.ShaderMaterial>();

export function updateVolumetricBeams(elapsed: number): void {
  activeVolumetricMaterials.forEach((m) => {
    m.uniforms.uTime.value = elapsed;
  });
  persistentVolumetricMaterials.forEach((m) => {
    m.uniforms.uTime.value = elapsed;
  });
}

export function clearVolumetricBeamRegistry(): void {
  activeVolumetricMaterials.clear();
}

export function createVolumetricCone(
  color: number,
  radius: number,
  height: number,
  opacity = 0.085,
  persistent = false
): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTime: { value: 0 }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mvPos = viewMatrix * wp;
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        float verticalFade = smoothstep(0.0, 0.85, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
        float edgeFade = pow(abs(dot(vNormal, vViewDir)), 1.65);
        // Animated swirling mist & floating dust shimmer inside the volumetric beam!
        float mist = 0.72 + 0.36 * noise(vWorldPos.xy * 1.4 + vec2(uTime * 0.16, -uTime * 0.22));
        float motes = pow(noise(vWorldPos.xz * 4.5 + vec2(uTime * 0.25, uTime * 0.32)), 4.0) * 0.65;
        float alpha = verticalFade * edgeFade * uOpacity * (mist + motes);
        gl_FragColor = vec4(uColor, alpha);
      }
    `
  });
  if (persistent) {
    persistentVolumetricMaterials.add(mat);
  } else {
    activeVolumetricMaterials.add(mat);
  }
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 20, 1, true), mat);
  mesh.renderOrder = 2;
  return mesh;
}

export function createWetPuddle(radiusX: number, radiusZ: number, tint = 0x162228): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color: tint,
    roughness: 0.05,
    metalness: 0.72,
    transparent: true,
    opacity: 0.56,
    envMapIntensity: 1.8,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 20), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.scale.set(radiusX, radiusZ, 1);
  return mesh;
}

export function createFluorescentFixture(color = 0xdceeff, intensity = 1.2): THREE.Group {
  const g = new THREE.Group();
  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.08, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.5, metalness: 0.65 })
  );
  g.add(housing);
  const tube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 1.38, 10),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: color,
      emissiveIntensity: intensity,
      roughness: 0.2
    })
  );
  tube.rotation.z = Math.PI / 2;
  tube.position.y = -0.055;
  g.add(tube);
  return g;
}

export function createOverheadPipeRun(length: number, color = 0x4b423c): THREE.Group {
  const g = new THREE.Group();
  const pipeMat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.48,
    metalness: 0.75
  });
  const mainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, length, 10), pipeMat);
  mainPipe.rotation.z = Math.PI / 2;
  g.add(mainPipe);

  const subPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, length, 8), pipeMat);
  subPipe.rotation.z = Math.PI / 2;
  subPipe.position.set(0, -0.14, 0.1);
  g.add(subPipe);

  // Bracket clamps along the pipe
  const clampMat = new THREE.MeshStandardMaterial({ color: 0x22252a, metalness: 0.85, roughness: 0.4 });
  const count = Math.max(2, Math.floor(length / 3.5));
  for (let i = 0; i < count; i++) {
    const x = -length * 0.45 + (i / Math.max(1, count - 1)) * length * 0.9;
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.24), clampMat);
    clamp.position.set(x, -0.04, 0.04);
    g.add(clamp);
  }
  return g;
}

export function createSwitchboardProp(): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.72, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x3b4248, metalness: 0.65, roughness: 0.45 })
  );
  g.add(box);
  const redLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.05, 0.04),
    new THREE.MeshBasicMaterial({ color: 0xff3b4e })
  );
  redLed.position.set(-0.14, 0.22, 0.08);
  g.add(redLed);
  const greenLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.05, 0.04),
    new THREE.MeshBasicMaterial({ color: 0x4ef29c })
  );
  greenLed.position.set(-0.04, 0.22, 0.08);
  g.add(greenLed);
  return g;
}

export function createContactShadowDisc(radius = 0.42, opacity = 0.48): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, `rgba(0,0,0,${opacity})`);
  grad.addColorStop(0.55, `rgba(0,0,0,${opacity * 0.55})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.015;
  return mesh;
}

/**
 * Upgrades all MeshStandardMaterials inside an environment with:
 * - 512px Normal maps, Roughness maps & real uv1 Ambient Occlusion (aoMap)
 * - Physical Clear Coat (MeshPhysicalMaterial) on glossy/polished/tiled/wet/lacquered surfaces
 * - Soft PCF Directional Shadows configured on every DirectionalLight in the scene!
 */
export function applyPbrDetailPass(
  root: THREE.Object3D,
  maps: {
    plasterNormal: THREE.CanvasTexture;
    plasterRoughness: THREE.CanvasTexture;
    plasterAO: THREE.CanvasTexture;
    woodNormal: THREE.CanvasTexture;
    woodAO: THREE.CanvasTexture;
    tileNormal: THREE.CanvasTexture;
    tileRoughness: THREE.CanvasTexture;
    tileAO: THREE.CanvasTexture;
    metalRoughness: THREE.CanvasTexture;
  },
  atmosphere: AtmosphereMode | 'subterranean' = 'horror',
  sceneLightsRoot?: THREE.Scene
): void {
  const envScale = atmosphere === 'day' ? 1.0 : atmosphere === 'dusk' ? 0.9 : 1.25;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mat = obj.material;
    if (!(mat instanceof THREE.MeshStandardMaterial)) return;

    // Ensure geometry has uv1 for real Three.js aoMap support!
    const geo = obj.geometry;
    if (geo && geo.attributes.uv && !geo.attributes.uv1) {
      geo.setAttribute('uv1', geo.attributes.uv);
    }

    mat.envMapIntensity = Math.max(mat.envMapIntensity, envScale);

    // Bind 512px Normal + Roughness + Crevice AO maps (kept on lightweight MeshStandardMaterial for 60 FPS!)
    if (!mat.normalMap) {
      if (mat.metalness > 0.35) {
        mat.roughnessMap = mat.roughnessMap ?? maps.metalRoughness;
        mat.normalMap = maps.plasterNormal;
        mat.normalScale.set(0.38, 0.38);
        mat.aoMap = mat.aoMap ?? maps.plasterAO;
        mat.aoMapIntensity = 0.65;
      } else if (mat.roughness < 0.66) {
        mat.normalMap = maps.tileNormal;
        mat.normalScale.set(0.55, 0.55);
        mat.roughnessMap = mat.roughnessMap ?? maps.tileRoughness;
        mat.aoMap = mat.aoMap ?? maps.tileAO;
        mat.aoMapIntensity = 0.8;
      } else {
        mat.normalMap = maps.plasterNormal;
        mat.normalScale.set(0.7, 0.7);
        mat.roughnessMap = mat.roughnessMap ?? maps.plasterRoughness;
        mat.aoMap = mat.aoMap ?? maps.plasterAO;
        mat.aoMapIntensity = 0.72;
      }
      mat.needsUpdate = true;
    }

    // Receive soft directional shadows on structural geometry
    if (obj.geometry instanceof THREE.BoxGeometry || obj.geometry instanceof THREE.CylinderGeometry) {
      obj.receiveShadow = true;
    }
  });

  // Tune all DirectionalLights in the scene for ultra-clean Soft Directional Shadows!
  if (sceneLightsRoot) {
    sceneLightsRoot.traverse((l) => {
      if (l instanceof THREE.DirectionalLight) {
        l.shadow.radius = 3.5;
        l.shadow.bias = -0.00045;
        l.shadow.normalBias = 0.028;
        if (l.shadow.camera.right < 16) {
          l.shadow.camera.left = -24;
          l.shadow.camera.right = 24;
          l.shadow.camera.top = 24;
          l.shadow.camera.bottom = -24;
          l.shadow.camera.near = 1.5;
          l.shadow.camera.far = 75;
          l.shadow.camera.updateProjectionMatrix();
        }
      }
    });
  }
}

/**
 * Adds bespoke AAA architectural realism props, volumetric light beams, wet puddles,
 * scattered papers, overhead conduit pipes, switchboards, and fluorescent fixtures
 * tailored to each of the 7 Boss Arenas & Sanctum without touching colliders or AI.
 */
export function decorateBossEnvironmentRealism(
  sceneId: string,
  root: THREE.Object3D
): THREE.ShaderMaterial[] {
  const deco = new THREE.Group();
  deco.name = 'aaa_realism_decor';
  const wetMats: THREE.ShaderMaterial[] = [];

  if (sceneId === 'exam_block') {
    // Reference Top-Right: Diagonal window god-rays, dark hanging ceiling fans, wet reflective aisle & scattered exam sheets!
    [-6.5, 0, 6.5].forEach((x) => {
      const fix = createFluorescentFixture(0xf0d6a0, 0.95);
      fix.position.set(x, 4.75, -2.0);
      deco.add(fix);
    });
    [-8.0, -2.5, 3.0].forEach((z) => {
      const ray = createVolumetricCone(0xffdf9e, 2.2, 6.8, 0.068);
      ray.position.set(-7.4, 2.35, z);
      ray.rotation.z = -0.72;
      deco.add(ray);
    });
    // Hanging dark metal ceiling fans
    [-3.8, 3.8].forEach((fx) => {
      const fan = new THREE.Group();
      fan.position.set(fx, 4.35, -1.5);
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.65, 8),
        new THREE.MeshStandardMaterial({ color: 0x1e2024, metalness: 0.7 })
      );
      rod.position.y = 0.25;
      fan.add(rod);
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0x222428, metalness: 0.5, roughness: 0.4 });
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.025, 0.14), bladeMat);
        blade.rotation.y = (b / 3) * Math.PI * 2;
        blade.position.x = Math.cos(blade.rotation.y) * 0.5;
        blade.position.z = -Math.sin(blade.rotation.y) * 0.5;
        fan.add(blade);
      }
      deco.add(fan);
    });

    const wetExam = createWetReflectiveFloorMaterial({
      baseColor: 0x2b2824,
      puddleColor: 0x0f1318,
      fogColor: 0x0b0e14,
      fogDensity: 0.032,
      wetness: 0.72,
      tileScale: 0.7,
      lights: [
        { pos: new THREE.Vector3(-8, 3.8, -2), color: new THREE.Color(0xffd28a), intensity: 2.2 },
        { pos: new THREE.Vector3(0, 4.4, -2), color: new THREE.Color(0xe6c88a), intensity: 1.8 },
        { pos: new THREE.Vector3(0, 3.6, -11), color: new THREE.Color(0xff3848), intensity: 2.2 }
      ]
    });
    wetMats.push(wetExam);
    const examFloor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), wetExam);
    examFloor.rotation.x = -Math.PI / 2;
    examFloor.position.set(0, 0.012, -1);
    deco.add(examFloor);

    const pipe = createOverheadPipeRun(24, 0x47413c);
    pipe.position.set(0, 4.55, 8.2);
    deco.add(pipe);
    const sb = createSwitchboardProp();
    sb.position.set(-10.2, 1.8, 8.5);
    deco.add(sb);

    const paperMat = new THREE.MeshStandardMaterial({ color: 0xe6dec8, roughness: 0.92, side: THREE.DoubleSide });
    for (let i = 0; i < 28; i++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.38), paperMat);
      p.rotation.x = -Math.PI / 2;
      p.rotation.z = (i * 1.37) % Math.PI;
      p.position.set(Math.sin(i * 2.1) * 9.5, 0.02, Math.cos(i * 1.7) * 9.5);
      deco.add(p);
    }
  } else if (sceneId === 'hostel_block') {
    // Reference Mid-Left: Mirror-wet hostel corridor with fluorescent light streaks & far-end crimson beacon!
    [-6, 0, 6, 12].forEach((z) => {
      const fix = createFluorescentFixture(0xdceeee, 1.0);
      fix.position.set(0, 3.85, z);
      deco.add(fix);
      const cone = createVolumetricCone(0xb8dce0, 2.0, 3.8, 0.055);
      cone.position.set(0, 1.9, z);
      deco.add(cone);
    });
    // Far-end crimson emergency beacon
    const redOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xff2238 })
    );
    redOrb.position.set(0, 3.45, -13.2);
    deco.add(redOrb);
    const redLight = new THREE.PointLight(0xff2238, 9.5, 16, 1.4);
    redLight.position.set(0, 3.3, -12.8);
    deco.add(redLight);

    const wetHostel = createWetReflectiveFloorMaterial({
      baseColor: 0x262e32,
      puddleColor: 0x0b1216,
      fogColor: 0x0a0d12,
      fogDensity: 0.036,
      wetness: 0.92,
      tileScale: 0.85,
      lights: [
        { pos: new THREE.Vector3(0, 3.7, 12), color: new THREE.Color(0xd8f0ee), intensity: 2.0 },
        { pos: new THREE.Vector3(0, 3.7, 6), color: new THREE.Color(0xd8f0ee), intensity: 2.0 },
        { pos: new THREE.Vector3(0, 3.7, 0), color: new THREE.Color(0xd8f0ee), intensity: 2.0 },
        { pos: new THREE.Vector3(0, 3.7, -6), color: new THREE.Color(0xd8f0ee), intensity: 2.0 },
        { pos: new THREE.Vector3(0, 3.4, -12.8), color: new THREE.Color(0xff2238), intensity: 3.8 }
      ]
    });
    wetMats.push(wetHostel);
    const corrFloor = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 30), wetHostel);
    corrFloor.rotation.x = -Math.PI / 2;
    corrFloor.position.set(0, 0.014, 0);
    deco.add(corrFloor);

    const pipe = createOverheadPipeRun(28, 0x3b484c);
    pipe.rotation.y = Math.PI / 2;
    pipe.position.set(-2.4, 3.62, 2);
    deco.add(pipe);
    const sb = createSwitchboardProp();
    sb.position.set(2.3, 1.7, 11.2);
    deco.add(sb);
  } else if (sceneId === 'flooded_lab') {
    // Reference Bottom-Left: Intense cyan-blue volumetric glow around stasis chamber + lab glassware beakers & flasks!
    const tankHalo = createVolumetricCone(0x4ef0ff, 3.4, 5.8, 0.095);
    tankHalo.position.set(0, 2.8, -10.2);
    deco.add(tankHalo);

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xc2f2ff,
      roughness: 0.08,
      metalness: 0.1,
      transmission: 0.65,
      transparent: true,
      opacity: 0.72
    });
    const liqMat = new THREE.MeshBasicMaterial({ color: 0x38d8f0 });
    [
      [-9.4, 1.0, 1.2],
      [-9.0, 1.0, 2.0],
      [9.4, 1.0, 1.2],
      [9.0, 1.0, 2.1]
    ].forEach(([bx, by, bz], i) => {
      const beaker = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.32, 12), glassMat);
      beaker.position.set(bx, by + 0.16, bz);
      deco.add(beaker);
      const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.18, 10), liqMat);
      liq.position.set(bx, by + 0.1, bz);
      deco.add(liq);
      if (i % 2 === 0) {
        const flask = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 12), glassMat);
        flask.position.set(bx + 0.3, by + 0.17, bz - 0.25);
        deco.add(flask);
      }
    });
  } else if (sceneId === 'theatre_workshop') {
    // Dramatic crimson, gold & violet spotlights + glossy wet varnished stage floor
    [
      [-4.2, 5.2, -5.2, 0xff5a68],
      [0, 5.4, -5.6, 0xf2c26b],
      [4.2, 5.2, -5.2, 0xb388ff]
    ].forEach(([sx, sy, sz, col]) => {
      const beam = createVolumetricCone(col, 2.8, 6.2, 0.08);
      beam.position.set(sx, sy - 2.6, sz);
      deco.add(beam);
    });
    const wetTheatre = createWetReflectiveFloorMaterial({
      baseColor: 0x26181c,
      puddleColor: 0x10080c,
      fogColor: 0x12080c,
      fogDensity: 0.032,
      wetness: 0.82,
      tileScale: 0.5,
      lights: [
        { pos: new THREE.Vector3(-4.2, 5.2, -5.2), color: new THREE.Color(0xff4258), intensity: 2.6 },
        { pos: new THREE.Vector3(0, 5.4, -5.6), color: new THREE.Color(0xf2c26b), intensity: 2.8 },
        { pos: new THREE.Vector3(4.2, 5.2, -5.2), color: new THREE.Color(0xb388ff), intensity: 2.6 }
      ]
    });
    wetMats.push(wetTheatre);
    const thFloor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), wetTheatre);
    thFloor.rotation.x = -Math.PI / 2;
    thFloor.position.set(0, 0.015, 2);
    deco.add(thFloor);

    const rig = createOverheadPipeRun(18, 0x2a2426);
    rig.position.set(0, 5.6, -5.5);
    deco.add(rig);
    const sb = createSwitchboardProp();
    sb.position.set(-9.5, 1.8, -1.5);
    deco.add(sb);
  } else if (sceneId === 'infinite_library') {
    // Reference Bottom-Center: Warm golden cathedral window god-rays, cloaked stone statues & mirror-wet marble aisle!
    [
      [0, 5.4, -2, 0xffd28e, 0.085],
      [-10.5, 5.2, -10.5, 0x8e6be8, 0.055],
      [10.5, 5.2, -10.5, 0x8e6be8, 0.055],
      [-10.5, 5.2, 10.5, 0x5be3f0, 0.055]
    ].forEach(([lx, ly, lz, col, op]) => {
      const beam = createVolumetricCone(col, 3.0, 10.5, op);
      beam.position.set(lx, ly, lz);
      if (lx === 0) beam.rotation.z = -0.22;
      deco.add(beam);
    });

    // Cloaked stone scholar statues flanking the golden central aisle (reference bottom-center!)
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b3538, roughness: 0.72, metalness: 0.15 });
    [-4.6, 4.6].forEach((sx) => {
      const st = new THREE.Group();
      st.position.set(sx, 0, -12.8);
      const ped = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 1.1), stoneMat);
      ped.position.y = 0.375;
      st.add(ped);
      const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.46, 2.25, 10), stoneMat);
      cloak.position.y = 1.85;
      st.add(cloak);
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), stoneMat);
      hood.position.y = 3.05;
      st.add(hood);
      deco.add(st);
    });

    const wetLib = createWetReflectiveFloorMaterial({
      baseColor: 0x241d2a,
      puddleColor: 0x0d0a14,
      fogColor: 0x0c0816,
      fogDensity: 0.032,
      wetness: 0.88,
      tileScale: 0.65,
      lights: [
        { pos: new THREE.Vector3(0, 6.0, 0), color: new THREE.Color(0xffcf84), intensity: 2.8 },
        { pos: new THREE.Vector3(-10, 5.5, -10), color: new THREE.Color(0x9a72f0), intensity: 2.0 },
        { pos: new THREE.Vector3(10, 5.5, -10), color: new THREE.Color(0x9a72f0), intensity: 2.0 },
        { pos: new THREE.Vector3(0, 5.5, 10), color: new THREE.Color(0x5be3f0), intensity: 1.8 }
      ]
    });
    wetMats.push(wetLib);
    const libFloor = new THREE.Mesh(new THREE.PlaneGeometry(31, 31), wetLib);
    libFloor.rotation.x = -Math.PI / 2;
    libFloor.position.set(0, 0.014, 0);
    deco.add(libFloor);

    const pageMat = new THREE.MeshStandardMaterial({ color: 0xe8dcf8, roughness: 0.88, side: THREE.DoubleSide });
    for (let i = 0; i < 26; i++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.34), pageMat);
      p.rotation.x = -Math.PI / 2;
      p.rotation.z = i * 0.9;
      p.position.set(Math.cos(i * 1.9) * 11.5, 0.022, Math.sin(i * 2.3) * 11.5);
      deco.add(p);
    }
  } else if (sceneId === 'admin_tower') {
    // Reference Bottom-Right: MASSIVE crimson backlit arched cathedral/clock rose-window behind Headmaster's throne + wet stone floor!
    const roseCanvas = document.createElement('canvas');
    roseCanvas.width = 512;
    roseCanvas.height = 512;
    const rctx = roseCanvas.getContext('2d')!;
    const rgrad = rctx.createRadialGradient(256, 256, 20, 256, 256, 250);
    rgrad.addColorStop(0, '#ff8888');
    rgrad.addColorStop(0.45, '#d42234');
    rgrad.addColorStop(0.85, '#4c0a14');
    rgrad.addColorStop(1, '#120406');
    rctx.fillStyle = rgrad;
    rctx.fillRect(0, 0, 512, 512);
    // Dark gothic architectural window mullions & clock spokes
    rctx.strokeStyle = '#120b0d';
    rctx.lineWidth = 14;
    [95, 175, 240].forEach((rad) => {
      rctx.beginPath();
      rctx.arc(256, 256, rad, 0, Math.PI * 2);
      rctx.stroke();
    });
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      rctx.beginPath();
      rctx.moveTo(256, 256);
      rctx.lineTo(256 + Math.cos(ang) * 256, 256 + Math.sin(ang) * 256);
      rctx.stroke();
    }
    const roseWindow = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 32),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(roseCanvas) })
    );
    roseWindow.position.set(0, 4.1, -16.45);
    deco.add(roseWindow);

    // Towering High-Backed Leather Executive Throne behind desk
    const throneMat = new THREE.MeshStandardMaterial({ color: 0x1a1214, roughness: 0.48, metalness: 0.25 });
    const throneBack = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.6, 0.35), throneMat);
    throneBack.position.set(0, 1.8, -14.85);
    deco.add(throneBack);
    [-0.95, 0.95].forEach((ax) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.3, 1.4), throneMat);
      arm.position.set(ax, 0.85, -14.3);
      deco.add(arm);
    });

    // Crimson volumetric backlight pouring forward from the cathedral window!
    const crimsonShaft = createVolumetricCone(0xff283e, 5.2, 11.5, 0.085);
    crimsonShaft.position.set(0, 3.6, -12.2);
    crimsonShaft.rotation.x = 0.65;
    deco.add(crimsonShaft);

    const crimsonGlow = new THREE.PointLight(0xff243c, 14.0, 24, 1.3);
    crimsonGlow.position.set(0, 4.2, -14.8);
    deco.add(crimsonGlow);

    const wetTower = createWetReflectiveFloorMaterial({
      baseColor: 0x201c1c,
      puddleColor: 0x0c080a,
      fogColor: 0x130d0b,
      fogDensity: 0.029,
      wetness: 0.94,
      tileScale: 0.6,
      lights: [
        { pos: new THREE.Vector3(0, 4.2, -14.5), color: new THREE.Color(0xff243c), intensity: 4.5 },
        { pos: new THREE.Vector3(-9.5, 5.8, -4.0), color: new THREE.Color(0xff3848), intensity: 2.2 },
        { pos: new THREE.Vector3(9.5, 5.8, -4.0), color: new THREE.Color(0xff3848), intensity: 2.2 },
        { pos: new THREE.Vector3(0, 5.8, 6.5), color: new THREE.Color(0xe6a252), intensity: 1.9 }
      ]
    });
    wetMats.push(wetTower);
    const towerFloor = new THREE.Mesh(new THREE.PlaneGeometry(33, 33), wetTower);
    towerFloor.rotation.x = -Math.PI / 2;
    towerFloor.position.set(0, 0.015, 0);
    deco.add(towerFloor);

    const pipe = createOverheadPipeRun(28, 0x3a3532);
    pipe.position.set(0, 6.55, 0);
    deco.add(pipe);
  } else if (sceneId === 'final_nightmare' || sceneId === 'auditorium' || sceneId === 'nightmare_hub') {
    // Reference Mid-Right: Floating tilted gold-framed oil portraits, crimson braziers & mirror-wet dark stone floor!
    [
      [0, 5.5, -13.0, 0xff3b52],
      [0, 5.5, 0, 0x5be3f0],
      [-11, 5.5, 0, 0x4ea7c9],
      [11, 5.5, 0, 0xe09a43]
    ].forEach(([lx, ly, lz, col]) => {
      const cone = createVolumetricCone(col, 3.1, 10.0, 0.06);
      cone.position.set(lx, ly, lz);
      deco.add(cone);
    });

    // Floating tilted antique gold-framed portraits hovering in the storm mist!
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xb68a44, metalness: 0.8, roughness: 0.35 });
    const canvasMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.7 });
    [
      [-6.8, 3.8, -7.2, 0.28, 0.22],
      [6.8, 4.2, -7.8, -0.32, -0.18],
      [-8.5, 4.9, 1.5, 0.45, -0.24],
      [8.5, 3.6, 2.2, -0.4, 0.25]
    ].forEach(([px, py, pz, ry, rz]) => {
      const frame = new THREE.Group();
      frame.position.set(px, py, pz);
      frame.rotation.set(0.08, ry, rz);
      const outer = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.0, 0.1), goldMat);
      const inner = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 1.72), canvasMat);
      inner.position.z = 0.056;
      frame.add(outer, inner);
      deco.add(frame);
    });

    // Flickering crimson braziers flanking the central corridor
    const brazierMat = new THREE.MeshStandardMaterial({ color: 0x222024, metalness: 0.75, roughness: 0.4 });
    [
      [-4.2, -7.5],
      [4.2, -7.5],
      [-4.2, 4.5],
      [4.2, 4.5]
    ].forEach(([bx, bz]) => {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.2, 0.85, 10), brazierMat);
      bowl.position.set(bx, 0.42, bz);
      deco.add(bowl);
      const ember = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff3b48 })
      );
      ember.position.set(bx, 0.92, bz);
      deco.add(ember);
    });

    const wetFinal = createWetReflectiveFloorMaterial({
      baseColor: 0x1c2028,
      puddleColor: 0x090c12,
      fogColor: 0x11070d,
      fogDensity: 0.026,
      wetness: 0.9,
      tileScale: 0.55,
      lights: [
        { pos: new THREE.Vector3(0, 5.2, -12), color: new THREE.Color(0xff2c46), intensity: 3.4 },
        { pos: new THREE.Vector3(0, 4.5, 0), color: new THREE.Color(0x5be3f0), intensity: 2.8 },
        { pos: new THREE.Vector3(-4.2, 1.4, -7.5), color: new THREE.Color(0xff4252), intensity: 2.2 },
        { pos: new THREE.Vector3(4.2, 1.4, -7.5), color: new THREE.Color(0xff4252), intensity: 2.2 }
      ]
    });
    wetMats.push(wetFinal);
    const finFloor = new THREE.Mesh(new THREE.PlaneGeometry(10.2, 34), wetFinal);
    finFloor.rotation.x = -Math.PI / 2;
    finFloor.position.set(0, 0.016, 0);
    deco.add(finFloor);
  }

  if (deco.children.length > 0) {
    root.add(deco);
  }
  return wetMats;
}
