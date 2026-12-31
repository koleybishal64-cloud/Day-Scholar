import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import type { GameSettings } from '../types';

// Reuse the beauty pass depth and the opaque surface finish encoded in alpha.
// RGB holds incoming specular light, alpha holds ambient visibility. No second
// scene traversal, normal buffer or full-resolution compositing pass is needed.
export class ScreenSpacePass extends Pass {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly shader: THREE.ShaderMaterial;
  private readonly quad: FullScreenQuad;
  private readonly scale: number;

  constructor(camera: THREE.PerspectiveCamera, settings: GameSettings) {
    super();
    this.needsSwap = false;
    this.scale = settings.quality === 'medium' || settings.quality === 'low' ? 0.375 : 0.5;
    const ultra = settings.quality === 'ultra';
    this.shader = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      defines: {
        AO_TAPS: ultra ? 12 : settings.quality === 'high' ? 8 : 6,
        RAY_STEPS: ultra ? 28 : 16,
        USE_OCCLUSION: Number(settings.ambientOcclusion),
        USE_REFLECTIONS: Number(settings.screenSpaceReflections)
      },
      uniforms: {
        tDepth: { value: null }, tColor: { value: null },
        uProjection: { value: camera.projectionMatrix },
        uPixel: { value: new THREE.Vector2() }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0., 1.);
        }`,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D tDepth, tColor;
        uniform mat4 uProjection;
        uniform vec2 uPixel;

        float viewZ(vec2 uv) {
          float depth = textureLod(tDepth, uv, 0.).r;
          return -uProjection[3][2] / (depth * 2. - 1. + uProjection[2][2]);
        }
        vec3 positionAt(vec2 uv) {
          float z = viewZ(uv);
          return vec3((uv * 2. - 1.) * (-z) / vec2(uProjection[0][0], uProjection[1][1]), z);
        }
        // Use the neighbour on the same side of a depth discontinuity.
        vec3 tangentAt(vec2 uv, vec3 p, vec2 offset) {
          vec3 a = positionAt(uv + offset) - p;
          vec3 b = p - positionAt(uv - offset);
          return abs(a.z) < abs(b.z) ? a : b;
        }
        float visibility(vec2 uv, vec3 p, vec3 n) {
          vec2 radius = vec2(uProjection[0][0], uProjection[1][1]) * (0.42 / max(-p.z, 2.0));
          vec2 dir = vec2(0.866, 0.5);
          float occ = 0.;
          for (int i = 0; i < AO_TAPS; i++) {
            float f = (float(i) + 0.7) / float(AO_TAPS);
            vec3 delta = positionAt(uv + dir * radius * f) - p;
            float d2 = max(dot(delta, delta), 0.00001);
            float horizon = max(0., dot(n, delta) * inversesqrt(d2) - 0.09);
            occ += horizon * max(0., 1. - d2 * 1.42);
            dir = mat2(-0.73737, 0.67549, -0.67549, -0.73737) * dir;
          }
          return 1. - min(0.44, occ * (1.65 / float(AO_TAPS)));
        }
        vec2 projectUv(vec3 p) {
          return 0.5 - 0.5 * vec2(uProjection[0][0], uProjection[1][1]) * p.xy / p.z;
        }
        vec3 reflectedLight(vec3 p, vec3 n, float gloss, inout float visibilityFactor) {
          vec3 eyeRay = normalize(p);
          vec3 ray = reflect(eyeRay, n);
          float facing = clamp(dot(-eyeRay, n), 0., 1.);
          if (gloss < 0.06 || facing < 0.035) return vec3(0.);
          vec3 origin = p + n * max(0.035, -0.003 * p.z);
          float prev = 0.;
          for (int i = 1; i <= RAY_STEPS; ++i) {
            float t = float(i) / float(RAY_STEPS);
            float stride = 0.07 + t * (1.65 + t * 16.);
            vec3 q = origin + ray * stride;
            if (q.z > -0.12) break;
            vec2 hit = projectUv(q);
            if (any(greaterThan(abs(hit - 0.5), vec2(0.495)))) break;
            float gap = viewZ(hit) - q.z;
            if (gap > 0.) {
              // Refine the first crossing and reject large gaps (foreground edges).
              float hi = stride, lo = prev;
              for (int j = 0; j < 4; ++j) {
                float mid = (lo + hi) * 0.5;
                vec3 m = origin + ray * mid;
                if (viewZ(projectUv(m)) > m.z) hi = mid; else lo = mid;
              }
              q = origin + ray * hi;
              hit = projectUv(q);
              if (viewZ(hit) - q.z > 0.13 + hi * 0.017 || hi < 0.09) break;
              vec2 edge = min(hit, 1. - hit);
              float fade = smoothstep(0., 0.09, min(edge.x, edge.y)) * (1. - smoothstep(8., 18., hi));
              float fresnel = 0.18 + 0.65 * pow(1. - facing, 4.);
              visibilityFactor *= 1. - gloss * fresnel * fade;
              return min(textureLod(tColor, hit, 0.).rgb, vec3(3.)) * gloss * fresnel * fade;
            }
            prev = stride;
          }
          return vec3(0.);
        }
        void main() {
          vec2 uv = (floor(vUv / uPixel) + 0.5) * uPixel;
          vec3 p = positionAt(uv);
          if (p.z < -44.) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
          vec3 dx = tangentAt(uv, p, vec2(uPixel.x, 0.));
          vec3 dy = tangentAt(uv, p, vec2(0., uPixel.y));
          vec3 normal = cross(dx, dy);
          vec3 n = normal * inversesqrt(max(dot(normal, normal), 1e-18));
          float ao = 1.;
          vec3 reflection = vec3(0.);
          #if USE_OCCLUSION
            ao = visibility(uv, p, n);
          #endif
          #if USE_REFLECTIONS
            float gloss = clamp(1. - textureLod(tColor, uv, 0.).a, 0., 1.);
            reflection = reflectedLight(p, n, gloss, ao);
          #endif
          gl_FragColor = mix(vec4(reflection, ao), vec4(0., 0., 0., 1.), smoothstep(30., 44., -p.z));
        }`
    });
    this.quad = new FullScreenQuad(this.shader);
  }

  get texture(): THREE.Texture { return this.target.texture; }

  override setSize(width: number, height: number): void {
    this.target.setSize(Math.max(1, Math.floor(width * this.scale)), Math.max(1, Math.floor(height * this.scale)));
    this.shader.uniforms.uPixel.value.set(1 / Math.max(1, Math.floor(width)), 1 / Math.max(1, Math.floor(height)));
  }

  override render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, source: THREE.WebGLRenderTarget): void {
    this.shader.uniforms.tDepth.value = source.depthTexture;
    this.shader.uniforms.tColor.value = source.texture;
    renderer.setRenderTarget(this.target);
    this.quad.render(renderer);
  }

  override dispose(): void {
    this.target.dispose();
    this.shader.dispose();
    this.quad.dispose();
  }
}
