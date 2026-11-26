import { retroShader } from '../styles/retro.js';
import { animeShader } from '../styles/anime.js';
import { noirShader } from '../styles/noir.js';
import { nightVisionShader } from '../styles/surveillance.js';
import { thermalShader } from '../styles/thermal.js';
import { BLOOM_INTENSITY_DEFAULT } from '../bloom.js';
import { msg } from '../i18n/marker.js';

/** Duration (ms) for shader intensity crossfade between style presets. */
export const TRANSITION_DURATION_MS = 500;
/** Map of style name to its GLSL shader module for post-process stages. */
export const STYLES = {
  retro: retroShader,
  surveillance: nightVisionShader,
  thermal: thermalShader,
  anime: animeShader,
  noir: noirShader,
};

/**
 * The tactical detection look: Dense at 75%.
 *
 * Owner playtest 2026-08-18: "detection mode… 75% weighted, with the 16% fade
 * and 5% outside, whatever we had. I want that as the default. It should just
 * happen." Fade and outside opacity live in GLOBAL_POST_DEFAULTS, so "whatever
 * we had" still needs nothing here — but they are 7% and 1% now, the outside
 * default having moved 5 → 3 → 1 as the owner locked final tuning after field trials (2026-08-24). What the quote asked for is the
 * baseline of the day, not the two numbers it happened to name.
 *
 * ONE object, shared by the first-load baseline below, by every military style,
 * AND by the Contacts context mode (which OWNS detection while active and
 * restores the prior state on exit — see contactsDetectionPolicy.js). Cockpit
 * deliberately does NOT touch detection: entering it with SPARSE selected leaves
 * SPARSE. Declared ahead of GLOBAL_POST_DEFAULTS because that baseline now reads
 * from it.
 */
export const MILITARY_DETECTION_PRESET = Object.freeze({
  mode: 'dense',
  densityPct: 75,
});

/** Baseline post-processing settings applied on first load (before share-link restore). */
export const GLOBAL_POST_DEFAULTS = {
  bloom: { enabled: false, intensity: BLOOM_INTENSITY_DEFAULT },
  sharpen: { enabled: true, intensity: 49 },
  hudVariant: 'tactical',
  hudVisible: true,
  // Detection is ON for EVERY style on a first run, Normal included (owner
  // directive 2026-08-22: "detect should also be on by default"). It is the
  // same preset object the military styles and Contacts already apply, so there
  // is one tactical look, not several that can drift.
  //
  // This is a first-LOAD baseline, not an override: `_applyGlobalPostDefaults`
  // runs before any share-link restore, so a link's `dm`/`dd` still lands on top
  // of it. It also deliberately leaves `_detectionUserOverridden` alone — the
  // flag means the OPERATOR hand-edited detection, and a factory default is not
  // that. Turning detection off by hand therefore still sets the flag and still
  // suppresses the military-style auto-enable for the rest of the session.
  detectionMode: MILITARY_DETECTION_PRESET.mode.toUpperCase(),
  detectionDensity: MILITARY_DETECTION_PRESET.densityPct,
  detectionAllocation: 'ELASTIC',
  detectionFadePct: 7,
  detectionOutsideOpacityPct: 1,
  celestialRing: false,
};

// Tactical style defaults applied when users select military style presets.
export const STYLE_PRESET_DEFAULTS = {
  retro: {
    bloom: { enabled: false, intensity: BLOOM_INTENSITY_DEFAULT },
    sharpen: { enabled: true, intensity: 49 },
    styleParams: {
      retro: {
        pixelation: 1.0,
        distortion: 0,
        instability: 0.42,
      },
    },
    hudVariant: 'tactical',
    hudVisible: true,
    detection: MILITARY_DETECTION_PRESET,
  },
  surveillance: {
    bloom: { enabled: false, intensity: BLOOM_INTENSITY_DEFAULT },
    sharpen: { enabled: true, intensity: 49 },
    styleParams: {
      surveillance: {
        gain: 0.18,
        bloom: 0.22,
        scanlineStr: 0.96,
        pixelation: 1.0,
      },
    },
    hudVariant: 'tactical',
    hudVisible: true,
    detection: MILITARY_DETECTION_PRESET,
  },
  thermal: {
    bloom: { enabled: false, intensity: BLOOM_INTENSITY_DEFAULT },
    sharpen: { enabled: true, intensity: 49 },
    styleParams: {
      thermal: {
        sensitivity: 0.85,
        bloom: 0.2,
        mode: 0.33,
        pixelation: 1.0,
      },
    },
    hudVariant: 'tactical',
    hudVisible: true,
    detection: MILITARY_DETECTION_PRESET,
  },
};

/**
 * The clarity stack the sharpen stage draws — a copy of `SHARPEN_SHADER`
 * in `src/render/cesium/effects.js`, which is the one that runs (the two
 * packages may not import across each other, so they cannot share it).
 * Edit both together: denoise, dehaze, local contrast, tone, sharpen,
 * all scaled by `amount`.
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

    clear = mix(clear, smoothed, clamp(amount * 0.28, 0.0, 0.55));

    float darkChannel = min(dark.r, min(dark.g, dark.b));
    float veil = smoothstep(0.35, 0.85, darkChannel);
    float dehaze = veil * clamp(amount * 0.5, 0.0, 0.9);
    if (dehaze > 0.001) {
      float transmission = clamp(1.0 - 0.65 * darkChannel, 0.3, 1.0);
      vec3 recovered = (clear - vec3(1.0)) / transmission + vec3(1.0);
      clear = mix(clear, clamp(recovered, 0.0, 1.0), dehaze);
    }

    float flatness = 1.0 - smoothstep(0.015, 0.16, localStd);
    float gain = 1.0 + flatness * clamp(amount, 0.0, 2.0) * 0.55;
    clear = clamp(mean + (clear - mean) * gain, 0.0, 1.0);

    float tone = clamp(amount, 0.0, 1.0);
    clear = mix(clear, smoothstep(vec3(0.0), vec3(1.0), clear), tone * 0.22);
    vec3 headroom = vec3(1.0) - clear;
    clear += vec3(0.025) * tone * headroom * headroom;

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
 * Stable display labels for the active style and inherited Cockpit vision.
 * English source text: render through t().
 */
export const STYLE_STATUS_LABELS = {
  normal: msg('NORMAL'),
  retro: msg('CRT'),
  surveillance: msg('NVG'),
  thermal: msg('FLIR'),
  anime: msg('ANIME'),
  noir: msg('NOIR'),
};
