import * as THREE from 'three';

/**
 * Physically-Inspired HDRI Atmospheric Scattering Sky Shader (GLSL).
 * Combines:
 * - Rayleigh zenith-to-horizon scattering gradient
 * - Mie forward-scattering solar / lunar halo & horizon glow
 * - Multi-octave drifting procedural cumulus & horror storm clouds lit by sun/moon
 * - Crisp faint night starfield in Horror Night mode
 */
export function createAtmosphericSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uTop: { value: new THREE.Color(0x2862a8) },
      uHorizon: { value: new THREE.Color(0xecd4ae) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.62, 0.35).normalize() },
      uSunColor: { value: new THREE.Color(0xfff0cc) },
      uCloudColor: { value: new THREE.Color(0xf8efe2) },
      uCloudShadow: { value: new THREE.Color(0x8ba2ba) },
      uCloudCoverage: { value: 0.48 },
      uStarIntensity: { value: 0.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        // The sky lies at the far plane even with short camera distances.
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * wp.xyz, 1.);
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uCloudColor;
      uniform vec3 uCloudShadow;
      uniform float uCloudCoverage;
      uniform float uStarIntensity;

      varying vec3 vWorldDir;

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
        float a = 0.52;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = rot * p * 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = max(dir.y, 0.0);

        // 1. Rayleigh atmospheric scattering gradient
        float rayleigh = pow(smoothstep(-0.05, 0.72, dir.y), 0.72);
        vec3 sky = mix(uHorizon, uTop, rayleigh);

        // Horizon aerial scattering band
        float horizonBand = exp(-abs(dir.y) * 9.0);
        sky += uHorizon * horizonBand * 0.22;

        // 2. Mie scattering halo around sun / moon
        float sunCos = max(dot(dir, normalize(uSunDir)), 0.0);
        float mieWide = pow(sunCos, 6.0) * 0.34;
        float mieTight = pow(sunCos, 64.0) * 0.85;
        float sunDisk = smoothstep(0.9985, 0.9996, sunCos) * 1.4;
        sky += uSunColor * (mieWide + mieTight + sunDisk);

        // 3. Subtle night stars above clouds
        if (uStarIntensity > 0.01 && dir.y > 0.08) {
          vec2 starUv = floor(dir.xz / (dir.y + 0.2) * 145.0);
          float s = hash(starUv);
          if (s > 0.994) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + s * 60.0);
            sky += vec3(0.82, 0.90, 1.0) * uStarIntensity * twinkle * smoothstep(0.08, 0.35, dir.y);
          }
        }

        // 4. Drifting Volumetric-Look Storm / Cumulus Clouds
        if (dir.y > 0.015) {
          vec2 cloudUv = dir.xz / (dir.y + 0.16) * 0.85 + vec2(uTime * 0.011, uTime * 0.005);
          float c1 = fbm(cloudUv);
          float c2 = fbm(cloudUv * 2.1 - vec2(uTime * 0.016, 0.0));
          float density = smoothstep(1.0 - uCloudCoverage, 0.92, c1 * 0.72 + c2 * 0.35);
          // Fade clouds smoothly near the horizon haze
          density *= smoothstep(0.015, 0.22, dir.y);

          // Silver-lining lighting toward the sun / moon!
          float silver = pow(sunCos, 8.0) * 0.75 + smoothstep(0.3, 0.8, c2) * 0.35;
          vec3 cloudCol = mix(uCloudShadow, uCloudColor, clamp(silver, 0.0, 1.0));
          cloudCol += uSunColor * pow(sunCos, 16.0) * 0.45 * (1.0 - density * 0.45);
          sky = mix(sky, cloudCol, density * 0.84);
        }

        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
}
