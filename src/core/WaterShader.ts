import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

export interface WaterShaderOptions {
  deepColor: number;
  shallowColor: number;
  skyColor: number;
  specularColor: number;
  opacity?: number;
  waveScale?: number;
  ritualGlow?: number;
}

/**
 * Custom GLSL Animated Water Shader with True Dual-Layer Voronoi Water Caustics,
 * multi-octave wave normals, Schlick Fresnel reflections, shore foam,
 * interactive proximity ripples around Dev, and ritual/electric distortion.
 */
export function createRealisticWaterMaterial(opts: WaterShaderOptions): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(opts.deepColor) },
      uShallowColor: { value: new THREE.Color(opts.shallowColor) },
      uSkyColor: { value: new THREE.Color(opts.skyColor) },
      uSpecularColor: { value: new THREE.Color(opts.specularColor) },
      uLightDir: { value: new THREE.Vector3(0.4, 0.85, 0.35).normalize() },
      uPlayerPos: { value: new THREE.Vector3(999, 0, 999) },
      uWaveScale: { value: opts.waveScale ?? 1.0 },
      uOpacity: { value: opts.opacity ?? 0.72 },
      uRitualIntensity: { value: opts.ritualGlow ?? 0.0 },
      uElectricIntensity: { value: 0.0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveScale;
      uniform float uRitualIntensity;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float w1 = sin(worldPos.x * 1.45 + uTime * 1.65) * 0.025;
        float w2 = cos(worldPos.z * 1.75 - uTime * 1.4) * 0.022;
        float w3 = sin((worldPos.x + worldPos.z) * 2.5 + uTime * 2.2) * 0.014;
        float ritualPulse = uRitualIntensity * sin(length(worldPos.xz) * 3.5 - uTime * 4.5) * 0.04;
        worldPos.y += (w1 + w2 + w3) * uWaveScale + ritualPulse;
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      uniform vec3 uSpecularColor;
      uniform vec3 uLightDir;
      uniform vec3 uPlayerPos;
      uniform float uWaveScale;
      uniform float uOpacity;
      uniform float uRitualIntensity;
      uniform float uElectricIntensity;

      varying vec3 vWorldPos;
      varying vec2 vUv;

      vec2 hash2(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }

      // True cellular Voronoi underwater caustics network!
      float voronoiCaustic(vec2 uv, float t) {
        vec2 i = floor(uv);
        vec2 f = fract(uv);
        float minDist = 1.0;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 neighbor = vec2(float(x), float(y));
            vec2 pt = hash2(i + neighbor);
            pt = 0.5 + 0.45 * sin(t * 1.1 + 6.2831 * pt);
            float d = length(neighbor + pt - f);
            minDist = min(minDist, d);
          }
        }
        return pow(clamp(minDist, 0.0, 1.0), 3.0);
      }

      float waveHeight(vec2 p, float t) {
        float h = 0.0;
        h += sin(p.x * 2.1 + t * 1.55) * 0.35;
        h += cos(p.y * 2.6 - t * 1.25) * 0.32;
        h += sin((p.x * 1.9 - p.y * 2.3) + t * 2.2) * 0.22;
        h += cos((p.x * 4.2 + p.y * 3.7) - t * 2.8) * 0.12;
        float distP = length(p - uPlayerPos.xz);
        if (distP < 5.8) {
          float falloff = smoothstep(5.8, 0.2, distP);
          h += sin(distP * 7.8 - t * 6.8) * 0.48 * falloff;
        }
        return h * uWaveScale;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.08;
        float hC = waveHeight(p, uTime);
        float hX = waveHeight(p + vec2(eps, 0.0), uTime);
        float hZ = waveHeight(p + vec2(0.0, eps), uTime);
        vec3 N = normalize(vec3((hC - hX) * 0.9, 1.0, (hC - hZ) * 0.9));

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uLightDir);
        vec3 H = normalize(L + V);

        // Schlick Fresnel reflection approximation
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = clamp(0.06 + pow(1.0 - ndotv, 3.8) * 0.9, 0.0, 1.0);

        // Depth absorption & shallow shore foam rim
        float edgeDist = length(vUv - 0.5) * 2.0;
        float depthFactor = smoothstep(1.0, 0.22, edgeDist);
        vec3 waterCol = mix(uShallowColor, uDeepColor, depthFactor);

        // Dual-layer animated underwater Voronoi water caustics!
        vec2 cUv = p * 0.58 + N.xz * 0.35;
        float c1 = voronoiCaustic(cUv + vec2(uTime * 0.14, -uTime * 0.11), uTime);
        float c2 = voronoiCaustic(cUv * 1.45 - vec2(uTime * 0.1, uTime * 0.16), uTime * 1.2);
        float caustics = clamp((c1 + c2) * 1.35, 0.0, 1.4);
        waterCol += (uShallowColor * 0.7 + uSpecularColor * 0.45) * caustics * (0.48 + (1.0 - depthFactor) * 0.45);

        // Subtle shore-edge ripple foam
        float foam = smoothstep(0.88, 0.99, edgeDist + hC * 0.04);
        waterCol = mix(waterCol, uSpecularColor * 0.75, foam * 0.32);

        // Sky / moon reflection blended by Fresnel
        vec3 reflCol = uSkyColor * (0.62 + 0.38 * sin(N.x * 6.0 + uTime * 0.8));
        vec3 col = mix(waterCol, reflCol, fresnel);

        // Crisp sun/moon specular glint across wave crests
        float spec = pow(max(dot(N, H), 0.0), 112.0);
        col += uSpecularColor * spec * 1.55;

        // Pond Ritual cyan-teal harmonic rings
        if (uRitualIntensity > 0.01) {
          float rDist = length(vUv - 0.5) * 2.0;
          float rings = smoothstep(0.62, 0.98, sin(rDist * 18.0 - uTime * 5.0));
          col += vec3(0.22, 0.9, 1.0) * rings * uRitualIntensity * 0.62;
        }

        // Flooded Lab electrified water arcs
        if (uElectricIntensity > 0.01) {
          float spark = pow(max(0.0, sin(p.x * 7.0 + uTime * 18.0) * sin(p.y * 6.5 - uTime * 15.0)), 6.0);
          col += vec3(0.45, 0.94, 1.0) * (0.3 + spark * 1.45) * uElectricIntensity;
        }

        // Distance atmospheric fog blend
        float camDist = length(cameraPosition - vWorldPos);
        float fogFactor = clamp(1.0 - exp(-camDist * camDist * 0.00055), 0.0, 0.72);
        col = mix(col, uSkyColor * 0.45, fogFactor);

        // Slightly more transparent at steep angles so the Planar Reflector underneath shines through!
        float finalAlpha = clamp(uOpacity * (0.72 + fresnel * 0.35), 0.42, 0.95);
        gl_FragColor = vec4(col, finalAlpha);
      }
    `
  });
}

/**
 * Creates a real-time Planar Mirror Reflection surface (Three.js Reflector)
 * placed subtly beneath animated water or reflective mirror floors.
 */
export function createPlanarReflector(
  geometry: THREE.BufferGeometry,
  color = 0x5c727d,
  textureSize = 512
): Reflector {
  const reflector = new Reflector(geometry, {
    clipBias: 0.003,
    textureWidth: textureSize,
    textureHeight: textureSize,
    color
  });
  reflector.rotation.x = -Math.PI / 2;
  return reflector;
}
