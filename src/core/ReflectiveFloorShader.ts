import * as THREE from 'three';

export interface WetFloorLight {
  pos: THREE.Vector3;
  color: THREE.Color;
  intensity: number;
}

export interface WetReflectiveFloorOptions {
  baseColor: number;
  puddleColor: number;
  fogColor: number;
  fogDensity: number;
  wetness: number; // 0 = dry, 1 = rain-drenched mirror
  tileScale?: number;
  isAsphalt?: boolean;
  lights: WetFloorLight[];
}

/**
 * Wet floor shading with directional and flashlight shadows.
 * Recreates the signature survival-horror rain-slick road & wet corridor reflections:
 * - Procedural puddle mask (dry rough patches vs. mirror-smooth wet pools)
 * - Animated micro-raindrop splash ripples on puddle surfaces
 * - Elongated GGX anisotropic specular reflection streaks from up to 6 scene lights
 *   (Watchman cabin glow, archway lamps, corridor fluorescents, far-end crimson beacon!)
 * - Distance FogExp2 integration so floors blend seamlessly into horror darkness.
 */
export function createWetReflectiveFloorMaterial(opts: WetReflectiveFloorOptions): THREE.ShaderMaterial {
  const lightPositions: THREE.Vector3[] = [];
  const lightColors: THREE.Vector3[] = [];
  for (let i = 0; i < 6; i++) {
    const l = opts.lights[i];
    if (l) {
      lightPositions.push(l.pos.clone());
      lightColors.push(new THREE.Vector3(l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity));
    } else {
      lightPositions.push(new THREE.Vector3(0, -100, 0));
      lightColors.push(new THREE.Vector3(0, 0, 0));
    }
  }

  return new THREE.ShaderMaterial({
    lights: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      uTime: { value: 0 },
      uWetness: { value: opts.wetness },
      uBaseColor: { value: new THREE.Color(opts.baseColor) },
      uPuddleColor: { value: new THREE.Color(opts.puddleColor) },
      uSkyReflect: { value: new THREE.Color(0x1b2d3b) },
      uFogColor: { value: new THREE.Color(opts.fogColor) },
      uFogDensity: { value: opts.fogDensity },
      uTileScale: { value: opts.tileScale ?? 0.5 },
      uIsAsphalt: { value: opts.isAsphalt ? 1.0 : 0.0 },
      uLightPos: { value: lightPositions },
      uLightCol: { value: lightColors },
      uFlashPos: { value: new THREE.Vector3(0, -100, 0) },
      uFlashDir: { value: new THREE.Vector3(0, 0, -1) },
      uFlashOn: { value: 0.0 }
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <shadowmap_pars_vertex>
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 worldPosition = wp;
        vec3 transformedNormal = normalize(normalMatrix * normal);
        #include <shadowmap_vertex>
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <packing>
      #include <shadowmap_pars_fragment>
      uniform float uTime;
      uniform float uWetness;
      uniform vec3 uBaseColor;
      uniform vec3 uPuddleColor;
      uniform vec3 uSkyReflect;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uTileScale;
      uniform float uIsAsphalt;
      uniform vec3 uLightPos[6];
      uniform vec3 uLightCol[6];
      uniform vec3 uFlashPos;
      uniform vec3 uFlashDir;
      uniform float uFlashOn;

      varying vec3 vWorldPos;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 wp = vWorldPos.xz;

        // Multi-scale organic puddle & wear mask
        float macro = fbm(wp * 0.28);
        float detail = fbm(wp * 1.9);
        float puddleMask = smoothstep(0.36, 0.68, macro) * uWetness;

        // Subtle tile grout lines when indoors (corridor/lab/library/tower)
        float tilePattern = 1.0;
        if (uIsAsphalt < 0.5) {
          vec2 g = abs(fract(wp * uTileScale) - 0.5);
          float grout = smoothstep(0.46, 0.495, max(g.x, g.y));
          tilePattern = 1.0 - grout * 0.28;
        } else {
          // Asphalt coarse aggregate grain
          tilePattern = 0.86 + detail * 0.24;
        }

        // Raindrop ripple normal perturbation in puddles
        float ripple = 0.0;
        if (uWetness > 0.2) {
          vec2 cell = floor(wp * 2.2);
          vec2 local = fract(wp * 2.2) - 0.5;
          float phase = fract(uTime * 1.15 + hash(cell) * 6.28);
          float d = length(local);
          float ring = (1.0 - smoothstep(0.0, 0.05, abs(d - phase * 0.42))) * (1.0 - phase);
          ripple = ring * puddleMask * 0.35;
        }

        vec3 N = normalize(vec3(
          (detail - 0.5) * mix(0.24, 0.055, puddleMask) + ripple * 0.4,
          1.0,
          (fbm(wp * 1.9 + vec2(4.2, 1.7)) - 0.5) * mix(0.24, 0.055, puddleMask) - ripple * 0.4
        ));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndotv, 3.8);

        // Darkened wet base albedo
        vec3 albedo = mix(uBaseColor, uPuddleColor, puddleMask * 0.72) * tilePattern;
        vec3 col = albedo * mix(0.42, 0.22, uWetness);

        float keyShadow = 1.;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          DirectionalLightShadow sun = directionalLightShadows[0];
          keyShadow = getShadow(directionalShadowMap[0], sun.shadowMapSize, sun.shadowIntensity,
                                sun.shadowBias, sun.shadowRadius, vDirectionalShadowCoord[0]);
        #endif
        // Daylight bounces off dry paving. Night lighting is dominated by fixtures.
        col += albedo * (1. - uWetness) * (0.32 + 1.65 * keyShadow);
        col *= mix(0.68, 1., keyShadow);

        // Ambient sky / moon reflection in puddles
        col += uSkyReflect * fresnel * (0.14 + puddleMask * 0.85);

        // Elongated wet-road / wet-corridor specular light streaks from scene lights!
        for (int i = 0; i < 6; i++) {
          vec3 lCol = uLightCol[i];
          if (dot(lCol, lCol) < 0.0001) continue;
          vec3 toL = uLightPos[i] - vWorldPos;
          float dist = length(toL);
          vec3 L = toL / max(dist, 0.001);
          float atten = 1.0 / (1.0 + 0.022 * dist * dist);

          // Diffuse pool
          float ndotl = max(dot(N, L), 0.0);
          col += albedo * lCol * ndotl * atten * 0.42;

          // Grazing mirror-like streak reflection (higher shininess inside puddles)
          vec3 H = normalize(L + V);
          float specPow = mix(18.0, 140.0, puddleMask);
          float spec = pow(max(dot(N, H), 0.0), specPow);
          // Broad wet halo streak along view vector
          float streak = pow(max(dot(N, H), 0.0), mix(6.0, 26.0, puddleMask)) * (0.28 + puddleMask * 0.9);
          col += lCol * (spec * (0.35 + puddleMask * 1.65) + streak * 0.42) * atten * (0.35 + fresnel * 1.25);
        }

        // Player Flashlight pool + wet glare
        if (uFlashOn > 0.5) {
          vec3 toF = vWorldPos - uFlashPos;
          float fDist = length(toF);
          vec3 fDir = toF / max(fDist, 0.001);
          float spot = smoothstep(0.76, 0.94, dot(fDir, normalize(uFlashDir)));
          #if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > 0
            SpotLightShadow torch = spotLightShadows[0];
            spot *= getShadow(spotShadowMap[0], torch.shadowMapSize, torch.shadowIntensity,
                              torch.shadowBias, torch.shadowRadius, vSpotLightCoord[0]);
          #endif
          float fAtten = 1.0 / (1.0 + 0.03 * fDist * fDist);
          col += (albedo * 1.35 + vec3(0.32, 0.28, 0.22) * (0.2 + puddleMask * 0.9)) * spot * fAtten * 1.65;
        }

        // Atmospheric exponential fog matching scene.fog
        float camDist = length(cameraPosition - vWorldPos);
        float fogAmt = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
        col = mix(col, uFogColor, clamp(fogAmt, 0.0, 0.96));

        // The compositor reads inverse gloss from opaque alpha. Keep dry roads matte.
        float gloss = clamp(uWetness * (0.24 + 0.76 * puddleMask), 0., 0.92);
        gl_FragColor = vec4(col, 1.0 - gloss);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
}

/**
 * Helper to update wetness, fog, and light intensities dynamically when switching Day/Dusk/Horror.
 */
export function updateWetFloorUniforms(
  mat: THREE.ShaderMaterial,
  elapsed: number,
  flashlightPos?: THREE.Vector3,
  flashlightDir?: THREE.Vector3,
  flashlightOn = false
): void {
  mat.uniforms.uTime.value = elapsed;
  if (flashlightPos && flashlightDir) {
    mat.uniforms.uFlashPos.value.copy(flashlightPos);
    mat.uniforms.uFlashDir.value.copy(flashlightDir);
    mat.uniforms.uFlashOn.value = flashlightOn ? 1.0 : 0.0;
  }
}
