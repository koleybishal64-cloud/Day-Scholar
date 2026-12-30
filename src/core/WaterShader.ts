import * as THREE from 'three';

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
 * Custom GLSL Animated Water Shader for the College Pond & Flooded Science Lab.
 * Features multi-octave wave normals, Schlick Fresnel reflections, depth-based color
 * absorption, interactive proximity ripples around Dev, and ritual energy distortion.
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
      uOpacity: { value: opts.opacity ?? 0.92 },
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
        float w1 = sin(worldPos.x * 1.4 + uTime * 1.6) * 0.025;
        float w2 = cos(worldPos.z * 1.7 - uTime * 1.35) * 0.022;
        float w3 = sin((worldPos.x + worldPos.z) * 2.4 + uTime * 2.1) * 0.014;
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

      float waveHeight(vec2 p, float t) {
        float h = 0.0;
        h += sin(p.x * 2.1 + t * 1.55) * 0.35;
        h += cos(p.y * 2.6 - t * 1.25) * 0.32;
        h += sin((p.x * 1.9 - p.y * 2.3) + t * 2.2) * 0.22;
        h += cos((p.x * 4.2 + p.y * 3.7) - t * 2.8) * 0.12;
        // Interactive expanding ripples when Dev steps near/into water
        float distP = length(p - uPlayerPos.xz);
        if (distP < 5.5) {
          float falloff = smoothstep(5.5, 0.2, distP);
          h += sin(distP * 7.5 - t * 6.5) * 0.45 * falloff;
        }
        return h * uWaveScale;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.08;
        float hC = waveHeight(p, uTime);
        float hX = waveHeight(p + vec2(eps, 0.0), uTime);
        float hZ = waveHeight(p + vec2(0.0, eps), uTime);
        vec3 N = normalize(vec3((hC - hX) * 0.85, 1.0, (hC - hZ) * 0.85));

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uLightDir);
        vec3 H = normalize(L + V);

        // Schlick Fresnel reflection approximation
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndotv, 3.6);
        fresnel = clamp(0.06 + fresnel * 0.88, 0.0, 1.0);

        // Radial edge depth feel (shallow near edges, dark abyss at center)
        float edgeDist = length(vUv - 0.5) * 2.0;
        float depthFactor = smoothstep(1.0, 0.22, edgeDist);
        vec3 waterCol = mix(uShallowColor, uDeepColor, depthFactor);

        // Subtle dark caustic shimmer
        float caustic = pow(max(0.0, sin(p.x * 3.2 + hC * 4.0) * cos(p.y * 3.5 - hC * 3.5)), 4.0);
        waterCol += uShallowColor * caustic * 0.22;

        // Distorted sky/moon reflection
        vec3 reflCol = uSkyColor * (0.65 + 0.35 * sin(N.x * 6.0 + uTime * 0.8));
        vec3 col = mix(waterCol, reflCol, fresnel);

        // Crisp water specular glint
        float spec = pow(max(dot(N, H), 0.0), 96.0);
        col += uSpecularColor * spec * 1.35;

        // Pond Ritual eerie cyan-teal distortion rings
        if (uRitualIntensity > 0.01) {
          float rDist = length(vUv - 0.5) * 2.0;
          float rings = smoothstep(0.65, 0.98, sin(rDist * 18.0 - uTime * 5.0));
          col += vec3(0.22, 0.88, 0.96) * rings * uRitualIntensity * 0.55;
        }

        // Flooded Lab electrified water arcs
        if (uElectricIntensity > 0.01) {
          float spark = pow(max(0.0, sin(p.x * 7.0 + uTime * 18.0) * sin(p.y * 6.5 - uTime * 15.0)), 6.0);
          col += vec3(0.45, 0.92, 1.0) * (0.28 + spark * 1.4) * uElectricIntensity;
        }

        // Distance atmospheric fog blend (matches FogExp2 aesthetics smoothly)
        float camDist = length(cameraPosition - vWorldPos);
        float fogFactor = clamp(1.0 - exp(-camDist * camDist * 0.00055), 0.0, 0.72);
        col = mix(col, uSkyColor * 0.5, fogFactor);

        gl_FragColor = vec4(col, uOpacity);
      }
    `
  });
}
