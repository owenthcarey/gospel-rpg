import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { Scene } from '@babylonjs/core/scene';
import type { EnvironmentProfile } from '../../content/environment';

/**
 * The sun is a flat disc with a crisp rim, as the dome's banded clouds are flat: the cosine of
 * its radius for a disc of 1 is SUN_RIM - SUN_RIM_PER_DISC, and it shades from sky to sun over
 * SUN_RIM_SOFTNESS either side of that, about one pixel at the game's fields of view, rather
 * than over half its radius as a soft glow.
 */
export const SUN_RIM = 0.9997;
export const SUN_RIM_PER_DISC = 0.000125;
export const SUN_RIM_SOFTNESS = 0.00002;
/** How much of a sky point is sun, from the cosine of its angle to the sun's centre. */
export function sunCover(toward: number, disc: number): number {
  if (disc < 0.001) return 0;
  const rim = SUN_RIM - disc * SUN_RIM_PER_DISC;
  const t = Math.min(1, Math.max(0, (toward - (rim - SUN_RIM_SOFTNESS)) / (2 * SUN_RIM_SOFTNESS)));
  return t * t * (3 - 2 * t);
}
const glsl = (value: number) => value.toFixed(6);

const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDirection;
void main(void) {
  vDirection = position;
  vec4 p = worldViewProjection * vec4(position, 1.0);
  // Always at the far plane: shaded only where nothing else covers it.
  gl_Position = p.xyww;
}`;
const fragmentSource = `
precision highp float;
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 glow;
uniform vec3 fogColor;
uniform vec3 sunColor;
uniform vec3 sunDirection;
uniform float disc;
uniform float clouds;
uniform float time;
uniform float linearOutput;
varying vec3 vDirection;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
#ifdef LOW
#define OCTAVES 2
#else
#define OCTAVES 4
#endif
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < OCTAVES; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
#ifdef LOW
  // The omitted octaves average 0.75 of the next amplitude; keep the same mean cover.
  v += a * 0.75;
#endif
  return v;
}
void main(void) {
  vec3 d = normalize(vDirection);
  float up = clamp(d.y, 0.0, 1.0);
  vec3 color = mix(horizon, zenith, pow(up, 0.5));
  float toward = max(dot(d, sunDirection), 0.0);
  color = mix(color, glow, pow(toward, 8.0) * 0.12 * (1.0 - up * 0.7));
  // Painterly cloud banks, projected onto a distant ceiling and drifting slowly.
  vec2 uv = d.xz / max(d.y + 0.12, 0.06) * 0.55 + vec2(time * 0.006, time * 0.0025);
  float n = fbm(uv * 1.3);
  float cover = smoothstep(0.62 - clouds * 0.3, 0.86 - clouds * 0.18, n) * smoothstep(0.0, 0.16, d.y);
  vec3 cloud = mix(mix(horizon, vec3(1.0), 0.6), sunColor, 0.18 + pow(toward, 4.0) * 0.4);
  cloud *= 0.92 + 0.12 * smoothstep(0.5, 0.9, n);
  color = mix(color, cloud, floor(cover * 3.0 + 0.5) / 3.0 * 0.7);
  // The horizon band and everything below it dissolve into the scene fog.
  color = mix(color, fogColor, smoothstep(0.1, -0.03, d.y));
  // The disc sits in front of the haze so a low sun still reads warm and bright.
  float rim = ${glsl(SUN_RIM)} - disc * ${glsl(SUN_RIM_PER_DISC)};
  float sun = smoothstep(rim - ${glsl(SUN_RIM_SOFTNESS)}, rim + ${glsl(SUN_RIM_SOFTNESS)}, toward) * step(0.001, disc);
  color = mix(color, sunColor, sun * (1.0 - cover * 0.5) * step(-0.01, d.y));
  gl_FragColor = vec4(linearOutput > 0.5 ? pow(max(color, 0.0), vec3(2.2)) : min(color, 1.0), 1.0);
}`;

/** Below this, the dome's fragment output is exactly its fog colour, without sun or cloud. */
const HAZE_BELOW = -0.03;

/**
 * The highest view direction's height (its y). Without roll the top edge holds the highest
 * ray: its corners when the camera looks down, its middle when it looks up.
 */
export function highestViewHeight(camera: Camera): number {
  const inverse = camera.getTransformationMatrix().clone().invert();
  const eye = camera.globalPosition;
  let highest = -1;
  for (const x of [-1, 0, 1]) {
    const far = Vector3.TransformCoordinates(new Vector3(x, 1, 0.5), inverse);
    highest = Math.max(highest, far.subtract(eye).normalize().y);
  }
  return highest;
}

/** A camera-following gradient sky. One draw; never pickable; ignores scene fog itself. */
export class SkyDome {
  readonly mesh: Mesh;
  readonly material: ShaderMaterial;
  /** The colour the dome paints below the horizon haze, in the scene's output space. */
  readonly haze = new Color4(0, 0, 0, 1);
  constructor(scene: Scene, radius: number) {
    this.mesh = CreateSphere(
      'sky-dome',
      { diameter: radius * 2, segments: 20, sideOrientation: Mesh.BACKSIDE },
      scene,
    );
    this.mesh.infiniteDistance = true;
    this.mesh.isPickable = false;
    this.mesh.applyFog = false;
    this.material = new ShaderMaterial(
      'sky-gradient',
      scene,
      { vertexSource, fragmentSource },
      {
        attributes: ['position'],
        uniforms: [
          'worldViewProjection',
          'zenith',
          'horizon',
          'glow',
          'fogColor',
          'sunColor',
          'sunDirection',
          'disc',
          'clouds',
          'time',
          'linearOutput',
        ],
      },
    );
    this.material.backFaceCulling = false;
    this.material.disableDepthWrite = true;
    this.material.depthFunction = Constants.LEQUAL;
    this.mesh.material = this.material;
    this.setTime(0);
  }
  apply(profile: EnvironmentProfile, sunDirection: Vector3, linearOutput: boolean): void {
    const m = this.material;
    m.setColor3('zenith', Color3.FromHexString(profile.sky.zenith));
    m.setColor3('horizon', Color3.FromHexString(profile.sky.horizon));
    m.setColor3('glow', Color3.FromHexString(profile.sky.glow));
    const fog = Color3.FromHexString(profile.fog.color);
    m.setColor3('fogColor', fog);
    // Mirror the shader's own output conversion, so the clear colour is the same pixel.
    const haze = linearOutput
      ? new Color3(fog.r ** 2.2, fog.g ** 2.2, fog.b ** 2.2)
      : new Color3(Math.min(fog.r, 1), Math.min(fog.g, 1), Math.min(fog.b, 1));
    this.haze.set(haze.r, haze.g, haze.b, 1);
    m.setColor3('sunColor', Color3.FromHexString(profile.sun.color));
    // The dome samples the direction toward the sun, opposite the light's travel.
    m.setVector3('sunDirection', sunDirection.scale(-1).normalize());
    m.setFloat('disc', profile.sun.disc);
    m.setFloat('clouds', profile.clouds);
    m.setFloat('linearOutput', linearOutput ? 1 : 0);
  }
  /**
   * Software rasterizers shade the far-plane dome even where the land covers it. When the whole
   * view lies below the haze it could paint only fog, so the clear colour stands in for it.
   */
  cull(camera: Camera): void {
    const visible = highestViewHeight(camera) > HAZE_BELOW - 0.02;
    if (this.mesh.isVisible !== visible) this.mesh.isVisible = visible;
  }
  /** Low compiles two cloud octaves instead of four. */
  quality(low: boolean): void {
    this.material.options.defines = low ? ['#define LOW'] : [];
  }
  setTime(time: number): void {
    this.material.setFloat('time', time);
  }
  dispose(): void {
    this.mesh.dispose();
    this.material.dispose();
  }
}
