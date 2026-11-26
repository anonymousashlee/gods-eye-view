/**
 * @module render/cesium/effects
 * @description The Cesium renderer's effects port
 * (`src/render/contract/effects.d.ts`) over `scene.postProcessStages`: each
 * style the app defines is one full-screen `PostProcessStage`, bloom is the
 * scene's own bloom stage, sharpen a stage of the port's own.
 *
 * A style's GLSL goes to Cesium as written: Cesium supplies `colorTexture`,
 * `colorTextureDimensions` and `v_textureCoordinates`, and declares
 * `out_FragColor` itself when the shader writes it. The port supplies
 * `intensity`, `time` and one uniform per parameter.
 *
 * Stages run in the order styles were defined, then sharpen. A style draws
 * while it is the style, and the styles it replaced while they fade out
 * (until their intensity goes to 0). An animated style that draws holds the
 * loop continuous and advances `time` each frame; nothing else asks for
 * frames but the one each change needs.
 *
 * Building the port changes nothing in the scene; the first `bloom` call
 * takes the scene's bloom stage, and disposal gives it back as it was.
 * `screenModulation` is no stage: it shades each marker in its own shader
 * (`screenModulation.js`), so the map, lines and shapes draw as they are.
 * Like the rest, it changes nothing in the scene until a sector is set.
 */
import * as Cesium from 'cesium';
import { provideUnboundEffects } from '../rendererOf.js';
import { listenerList, uncaught } from './common.js';
import {
  createCesiumScreenModulation,
  screenModulationSupported,
} from './screenModulation.js';

/** Below this a style, bloom or sharpen draws nothing, so it runs no pass. */
const OFF = 0.001;
/** Bloom below this strength runs no pass. */
const BLOOM_FLOOR = 0.06;
/** Uniform names a parameter key may not take. */
const RESERVED = new Set([
  'colorTexture',
  'colorTextureDimensions',
  'v_textureCoordinates',
  'intensity',
  'time',
]);
const BLOOM_UNIFORMS = [
  'glowOnly',
  'contrast',
  'brightness',
  'delta',
  'sigma',
  'stepSize',
];

/**
 * The clarity stack, run as the sharpen stage: one pass that does five
 * things to the frame in order, every one of them scaled by `amount`
 * (0.1 at intensity 0, 2.1 at 100, so the low end is a near-identity).
 *
 *   1. Edge-aware denoise — a bilateral-ish 3x3 that flattens sensor grain
 *      over uniform ground and leaves the luminance jump at an edge alone.
 *   2. Dark-channel dehaze — a haze veil lifts the darkest pixel in the
 *      window; where the dark channel is high the veil is subtracted back
 *      out, which is what puts contrast back into a washed-out road.
 *   3. Local contrast — CLAHE's idea without the histogram: a gain on the
 *      deviation from the local mean, given only where the neighbourhood is
 *      flat and clipped so it cannot run away on noise.
 *   4. Tone mapping — an S about mid-grey plus a lift beneath it, so the
 *      curve's shadow crush is given back and the top rolls off instead of
 *      pinning.
 *   5. Multi-mode sharpen — unsharp against an orientation-weighted blend
 *      of the cross, diagonal and box kernels: lane markings answer to the
 *      cross, cast shadows to the diagonal, isotropic texture to the box.
 *
 * One 3x3 gather feeds all five — nine taps, the count the plain unsharp
 * mask already spent — so the stack costs the pass it replaces.
 */
export const SHARPEN_SHADER = /* glsl */ `
  uniform sampler2D colorTexture;
  uniform vec2 colorTextureDimensions;
  uniform float amount;
  in vec2 v_textureCoordinates;

  float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
  }

  void main() {
    vec2 uv = v_textureCoordinates;
    vec2 texel = 1.0 / colorTextureDimensions;
    vec4 source = texture(colorTexture, uv);
    vec3 centre = source.rgb;
    float centreLuma = luma(centre);

    vec2 offset[9] = vec2[9](
      vec2(-1.0, -1.0), vec2(0.0, -1.0), vec2(1.0, -1.0),
      vec2(-1.0,  0.0), vec2(0.0,  0.0), vec2(1.0,  0.0),
      vec2(-1.0,  1.0), vec2(0.0,  1.0), vec2(1.0,  1.0)
    );
    vec3 tap[9];
    vec3 sum = vec3(0.0);
    vec3 sumSq = vec3(0.0);
    vec3 dark = vec3(1.0);
    vec3 bilateral = vec3(0.0);
    float bilateralWeight = 0.0;
    float lumaSum = 0.0;
    float lumaSumSq = 0.0;

    for (int i = 0; i < 9; i++) {
      vec3 near = texture(colorTexture, uv + offset[i] * texel).rgb;
      tap[i] = near;
      sum += near;
      sumSq += near * near;
      dark = min(dark, near);
      float l = luma(near);
      lumaSum += l;
      lumaSumSq += l * l;
      // Bilateral weight: near taps count for more, taps unlike the
      // centre count for less, so a smooth patch averages and an edge does
      // not bleed across itself.
      float spatial = exp(-dot(offset[i], offset[i]) * 0.25);
      float delta = l - centreLuma;
      float range = exp(-delta * delta * 40.0);
      bilateral += near * (spatial * range);
      bilateralWeight += spatial * range;
    }

    vec3 mean = sum / 9.0;
    vec3 spread = max(sumSq / 9.0 - mean * mean, vec3(0.0));
    float localLuma = lumaSum / 9.0;
    float localVariance = max(lumaSumSq / 9.0 - localLuma * localLuma, 0.0);
    float localStd = sqrt(localVariance);
    vec3 smoothed = bilateral / max(bilateralWeight, 0.0001);
    vec3 clear = centre;

    // 1. Denoise: strength climbs with amount and stops well short of a
    //    plain box blur, which would take 1-pixel targets with the grain.
    clear = mix(clear, smoothed, clamp(amount * 0.28, 0.0, 0.55));

    // 2. Dehaze: the dark channel is only a veil where the window holds no
    //    dark pixel at all — a shadow or a dark vehicle reads low and is
    //    left alone; smog, thin cirrus and haze read high and come out.
    float darkChannel = min(dark.r, min(dark.g, dark.b));
    float veil = smoothstep(0.35, 0.85, darkChannel);
    float dehaze = veil * clamp(amount * 0.5, 0.0, 0.9);
    if (dehaze > 0.001) {
      float transmission = clamp(1.0 - 0.65 * darkChannel, 0.3, 1.0);
      vec3 recovered = (clear - vec3(1.0)) / transmission + vec3(1.0);
      clear = mix(clear, clamp(recovered, 0.0, 1.0), dehaze);
    }

    // 3. Local contrast: the CLAHE clip, as a ceiling on the gain rather
    //    than on a histogram — flat ground gets the boost, real edges have
    //    a local std of their own and get almost none.
    float flatness = 1.0 - smoothstep(0.015, 0.16, localStd);
    float gain = 1.0 + flatness * clamp(amount, 0.0, 2.0) * 0.55;
    clear = clamp(mean + (clear - mean) * gain, 0.0, 1.0);

    // 4. Tone: the S-curve is the compression, the lift under it is what
    //    keeps the curve from costing the shadows it darkens.
    float tone = clamp(amount, 0.0, 1.0);
    clear = mix(clear, smoothstep(vec3(0.0), vec3(1.0), clear), tone * 0.22);
    vec3 headroom = vec3(1.0) - clear;
    clear += vec3(0.025) * tone * headroom * headroom;

    // 5. Sharpen: which kernel the structure agrees with decides the blend,
    //    and only structure gets detail — on flat ground the residual is
    //    grain, and adding it back would undo the denoise above.
    vec3 n = tap[1];
    vec3 s = tap[7];
    vec3 e = tap[5];
    vec3 w = tap[3];
    vec3 ne = tap[2];
    vec3 nw = tap[0];
    vec3 se = tap[8];
    vec3 sw = tap[6];
    vec3 crossBlur = (n + s + e + w) * 0.25;
    vec3 diagonalBlur = (ne + nw + se + sw) * 0.25;
    vec3 boxBlur = (sum - centre) * 0.125;
    float axis = abs(luma(e) - luma(w)) + abs(luma(n) - luma(s));
    float diagonal = abs(luma(ne) - luma(sw)) + abs(luma(nw) - luma(se));
    float orientation = axis + diagonal + 0.0001;
    vec3 detail =
      ((centre - crossBlur) * axis + (centre - diagonalBlur) * diagonal) /
        orientation * 0.65 +
      (centre - boxBlur) * 0.35;
    float structure = smoothstep(0.008, 0.09, localStd);
    clear += detail * amount * 0.85 * structure;

    out_FragColor = vec4(clamp(clear, 0.0, 1.0), source.a);
  }
`;

/**
 * The bloom stage's uniforms for a strength, 0..1: none below
 * `BLOOM_FLOOR`, then eased from a faint glow to a wide one.
 * @param {number} strength
 */
export function bloomUniforms(strength) {
  const s = strength <= BLOOM_FLOOR ? 0 : (strength - BLOOM_FLOOR) / 0.94;
  const eased = s * s * (3 - 2 * s);
  return {
    contrast: 255 - eased * 168,
    brightness: -0.5 + eased * 0.36,
    sigma: 0.28 + eased * 6.3,
    delta: 0.2 + eased * 2.25,
    stepSize: 1 + eased * 1.25,
  };
}

const clamp01 = (value) => Math.min(1, Math.max(0, Number(value) || 0));

/**
 * @param {object} scene A Cesium scene.
 * @param {{
 *   capabilities: ReadonlySet<string>,
 *   frame: import('../contract/frame').FramePort,
 *   report: (error: unknown) => void,
 *   createStage?: (options: object) => object,
 * }} options `createStage` makes a `PostProcessStage`; tests pass fakes.
 * @returns {{port: import('../contract/effects').EffectsPort,
 *   dispose: () => void}}
 */
export function createCesiumEffects(
  scene,
  {
    capabilities,
    frame,
    report,
    createStage = (options) => new Cesium.PostProcessStage(options),
  },
) {
  const stages = scene.postProcessStages;
  /** Defined styles in definition order: id → record. */
  const styles = new Map();
  /** The style, and those it replaced still fading out. */
  let current = null;
  const fading = new Set();
  const listeners = listenerList(report);

  let bloomTaken = null;
  let bloomEnabled = false;
  let bloomStrength = 0;
  let sharpenStage = null;
  let sharpenEnabled = false;
  let sharpenAmount = 0;

  // The animation clock: running while an animated style draws.
  let release = null;
  let offFrame = null;
  let disposed = false;
  const started = performance.now();

  /** Whether the modulation pass drew when listeners last heard. */
  let modulationListed = false;
  const modulation = capabilities.has('screenModulation')
    ? createCesiumScreenModulation(scene, {
        frame,
        // The pass stopped drawing on its own (a shader it cannot take).
        onChange: () => {
          if (gone() || modulation.draws() === modulationListed) return;
          modulationListed = modulation.draws();
          if (listeners.size) listeners.fire(port.diagnostics());
        },
      })
    : null;

  // Disposed, or the scene went first and took its stages with it.
  const gone = () => disposed || scene.isDestroyed?.() === true;

  const drawing = (record) =>
    (record.id === current || fading.has(record.id)) && record.intensity > OFF;

  function makeStage(record) {
    const uniforms = { intensity: record.intensity, time: 0 };
    for (const p of record.params) uniforms[p.key] = record.values[p.key];
    const stage = createStage({
      name: `effects_style_${record.id}`,
      fragmentShader: record.glsl,
      uniforms,
    });
    stage.enabled = false;
    stages.add(stage);
    return stage;
  }

  function makeSharpen() {
    sharpenStage = createStage({
      name: 'effects_sharpen',
      fragmentShader: SHARPEN_SHADER,
      uniforms: { amount: 0.1 + sharpenAmount * 2 },
    });
    sharpenStage.enabled = false;
    stages.add(sharpenStage);
  }

  /** Puts each stage's enabled flag and the clock in step with the state. */
  function apply() {
    let animated = false;
    for (const record of styles.values()) {
      const on = drawing(record);
      record.stage.enabled = on;
      record.stage.uniforms.intensity = record.intensity;
      if (on && record.animated) animated = true;
    }
    if (bloomTaken)
      scene.postProcessStages.bloom.enabled =
        bloomEnabled && bloomStrength > BLOOM_FLOOR;
    if (sharpenStage)
      sharpenStage.enabled = sharpenEnabled && sharpenAmount > OFF;
    if (animated && !release) {
      offFrame = frame.on('preRender', tick);
      release = frame.holdContinuous('effects:animated');
    } else if (!animated && release) {
      stopClock();
    }
  }

  function tick(t) {
    const seconds = ((t?.now ?? performance.now()) - started) / 1000;
    for (const record of styles.values())
      if (record.animated) record.stage.uniforms.time = seconds;
  }

  function stopClock() {
    offFrame?.();
    offFrame = null;
    release?.();
    release = null;
  }

  function changed(reason) {
    if (gone()) return;
    apply();
    frame.requestRender(reason);
    // A fade changes every frame: its diagnostics are listed only for ears.
    if (listeners.size) listeners.fire(port.diagnostics());
  }

  /** Whether `id` names a style; changes to unknown ones are ignored. */
  const known = (id) => capabilities.has('styles') && styles.has(id);

  const port = {
    styles: () =>
      capabilities.has('styles')
        ? [...styles.values()].map(({ id, params, animated }) => ({
            id,
            params: params.map((p) => ({ ...p })),
            animated,
          }))
        : [],
    defineStyle(definition) {
      if (
        gone() ||
        !capabilities.has('styles') ||
        typeof definition?.shader?.glsl !== 'string'
      )
        return null;
      const id = String(definition.id);
      const params = (definition.params ?? []).map((p) => ({ ...p }));
      for (const p of params)
        if (RESERVED.has(p.key) || !/^[A-Za-z_]\w*$/.test(p.key))
          throw new TypeError(`Style parameter name not allowed: ${p.key}`);
      const previous = styles.get(id);
      const record = {
        id,
        params,
        animated: Boolean(definition.animated),
        glsl: definition.shader.glsl,
        intensity: previous?.intensity ?? 1,
        values: Object.fromEntries(
          params.map((p) => [
            p.key,
            previous && p.key in previous.values
              ? previous.values[p.key]
              : p.default,
          ]),
        ),
        stage: null,
      };
      if (previous) {
        stages.remove(previous.stage);
        styles.delete(id);
      }
      record.stage = makeStage(record);
      styles.set(id, record);
      // Sharpen runs after every style, so it moves behind a new one.
      if (sharpenStage) {
        stages.remove(sharpenStage);
        makeSharpen();
      }
      changed('effects-style');
      let removed = false;
      return () => {
        if (removed) return;
        removed = true;
        if (gone() || styles.get(id) !== record) return;
        styles.delete(id);
        stages.remove(record.stage);
        fading.delete(id);
        if (current === id) current = null;
        changed('effects-style');
      };
    },
    setStyle(id, params) {
      if (gone() || !capabilities.has('styles')) return;
      const next = id === null || id === undefined ? null : String(id);
      if (next !== null && !styles.has(next)) return;
      if (next !== current) {
        if (current !== null && styles.get(current)?.intensity > OFF)
          fading.add(current);
        if (next !== null) fading.delete(next);
        current = next;
      }
      if (next !== null && params) assignParams(styles.get(next), params);
      changed('effects-style');
    },
    setStyleIntensity(id, intensity) {
      if (gone() || !known(id)) return;
      const record = styles.get(id);
      record.intensity = clamp01(intensity);
      if (record.intensity <= OFF) fading.delete(id);
      changed('effects-style');
    },
    setStyleParams(id, params) {
      if (gone() || !known(id)) return;
      assignParams(styles.get(id), params);
      changed('effects-style');
    },
    bloom({ enabled, strength } = {}) {
      if (gone() || !capabilities.has('bloom')) return;
      const bloom = scene.postProcessStages.bloom;
      if (!bloomTaken) {
        bloomTaken = {
          enabled: bloom.enabled,
          uniforms: Object.fromEntries(
            BLOOM_UNIFORMS.map((name) => [name, bloom.uniforms[name]]),
          ),
        };
        bloom.uniforms.glowOnly = false;
      }
      bloomEnabled = Boolean(enabled);
      if (strength !== undefined) bloomStrength = clamp01(strength);
      Object.assign(bloom.uniforms, bloomUniforms(bloomStrength));
      changed('effects-bloom');
    },
    sharpen({ enabled, amount } = {}) {
      if (gone() || !capabilities.has('sharpen')) return;
      sharpenEnabled = Boolean(enabled);
      if (amount !== undefined) sharpenAmount = clamp01(amount);
      if (!sharpenStage) makeSharpen();
      sharpenStage.uniforms.amount = 0.1 + sharpenAmount * 2;
      changed('effects-sharpen');
    },
    diagnostics: () => ({
      style: current,
      passes: [
        ...[...styles.values()]
          .filter((record) => record.stage.enabled)
          .map((record) => `style:${record.id}`),
        ...(bloomTaken && scene.postProcessStages.bloom.enabled
          ? ['bloom']
          : []),
        ...(sharpenStage?.enabled ? ['sharpen'] : []),
        ...(modulation?.draws() ? ['screenModulation'] : []),
      ],
    }),
    on(event, cb) {
      if (event !== 'change') return () => {};
      return listeners.on(cb);
    },
  };

  if (modulation)
    port.screenModulation = (sector) => {
      if (gone()) return;
      modulation.set(sector ?? null);
      // Its own render demand: a sweep moving where nothing is shaded asks
      // for no frame. Listeners hear when the pass starts or stops.
      if (modulation.draws() === modulationListed) return;
      modulationListed = modulation.draws();
      listeners.fire(port.diagnostics());
    };

  function assignParams(record, params) {
    for (const [key, value] of Object.entries(params ?? {})) {
      if (!(key in record.values)) continue;
      record.values[key] = Number(value);
      record.stage.uniforms[key] = Number(value);
    }
  }

  return {
    port,
    /** Removes the port's stages and gives the scene's bloom back. */
    dispose() {
      if (disposed) return;
      disposed = true;
      stopClock();
      listeners.clear();
      modulation?.dispose();
      // A destroyed scene took its stages with it.
      if (scene.isDestroyed?.()) {
        styles.clear();
        sharpenStage = null;
        bloomTaken = null;
        return;
      }
      for (const record of styles.values()) stages.remove(record.stage);
      styles.clear();
      if (sharpenStage) stages.remove(sharpenStage);
      sharpenStage = null;
      if (bloomTaken) {
        const bloom = scene.postProcessStages.bloom;
        Object.assign(bloom.uniforms, bloomTaken.uniforms);
        bloom.enabled = bloomTaken.enabled;
        bloomTaken = null;
      }
    },
  };
}

/**
 * The frame port's members the effects port uses, straight over a scene no
 * renderer drives: a hold asks for the next frame after each one drawn.
 * @param {object} scene
 */
function sceneFrame(scene) {
  return {
    on: (phase, cb) =>
      scene[phase].addEventListener(() => cb({ now: performance.now() })),
    requestRender: () => scene.requestRender(),
    holdContinuous() {
      const off = scene.postRender.addEventListener(() =>
        scene.requestRender(),
      );
      scene.requestRender();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        off();
        if (!scene.isDestroyed?.()) scene.requestRender();
      };
    },
  };
}

// A Cesium viewer with no renderer bound to it gets an
// effects port over its scene when code first asks `findEffects` for one.
provideUnboundEffects((viewer) => {
  const scene = viewer.scene;
  // By shape, not `instanceof`: the viewer may come from another
  // copy of Cesium.
  if (
    typeof scene?.postProcessStages?.add !== 'function' ||
    typeof scene.postProcessStages.remove !== 'function' ||
    !scene.postProcessStages.bloom ||
    typeof scene.preRender?.addEventListener !== 'function' ||
    typeof scene.postRender?.addEventListener !== 'function' ||
    typeof scene.requestRender !== 'function'
  )
    return null;
  return createCesiumEffects(scene, {
    capabilities: new Set([
      'styles',
      'bloom',
      'sharpen',
      ...(screenModulationSupported() ? ['screenModulation'] : []),
    ]),
    frame: sceneFrame(scene),
    report: uncaught,
  });
});
