<script setup>
import { computed, onBeforeUnmount, ref } from 'vue';
import { t } from '../../../i18n/index.js';
import { attachCctvVideo } from '../../../layers/cctv/videoPlayback.js';
import UiCloseButton from '../../kit/UiCloseButton.vue';
import UiIcon from '../../kit/UiIcon.vue';

/**
 * A multi-camera monitoring wall: every registered feed in its own panel with
 * a LIVE / OFFLINE indicator, click-to-enlarge, over the existing dashboard.
 *
 * Video feeds (hls / mp4 / webm) play through `/api/cctv/media/:id` using the
 * shared `attachCctvVideo` helper (HLS lease handling included). Still feeds
 * refresh a `/api/cctv/frame/:id` image. The server caps concurrent HLS pull
 * sessions at two, so HLS tiles beyond that degrade to their snapshot frame
 * instead of competing for a slot.
 *
 * Vue invokes a function template ref on *every* patch, not only on mount, so
 * `attach` is keyed and idempotent: repeat calls with the same element are
 * no-ops, and only the status map is reactive. Playbacks live in a plain Map
 * so rendering can never re-trigger itself.
 */

const VIDEO_TYPES = new Set(['hls', 'mp4', 'webm']);
// The server's HLS_LIMITS.sessions; keep HLS tiles within it.
const HLS_CONCURRENT_LIMIT = 2;
const MAX_TILES = 18;
// The expanded view plays the same camera under its own key, so opening it
// never tears down the wall tile behind it.
const EXPANDED_PREFIX = 'expanded:';

const props = defineProps({
  /** Called to close the wall (the panel's × or Esc). */
  onClose: { type: Function, default: () => {} },
});

const sources = ref([]);
const loading = ref(true);
const failed = ref(false);
const expandedId = ref(null);

/** Camera id -> 'connecting' | 'live' | 'offline', for the badges. */
const statuses = ref(new Map());

/** Key -> `{el, dispose}`. Plain Map: playback bookkeeping must not render. */
const media = new Map();

/** Key -> the stable template-ref closure Vue keeps calling on each patch. */
const refFns = new Map();

const videoFeeds = computed(() =>
  sources.value.filter((s) => VIDEO_TYPES.has(s.feedType)),
);
const imageFeeds = computed(() =>
  sources.value.filter(
    (s) => !VIDEO_TYPES.has(s.feedType) && Number.isFinite(s.lat),
  ),
);

/**
 * The wall: video feeds first (HLS past the concurrency cap render as stills),
 * then still feeds, capped so a 2,500-camera catalog never opens 2,500 tiles.
 */
const visibleTiles = computed(() => {
  const out = [];
  let hlsSeen = 0;
  for (const s of videoFeeds.value) {
    if (out.length >= MAX_TILES) break;
    if (s.feedType === 'hls') {
      hlsSeen += 1;
      out.push({
        camera: s,
        mode: hlsSeen <= HLS_CONCURRENT_LIMIT ? 'video' : 'image',
      });
    } else {
      out.push({ camera: s, mode: 'video' });
    }
  }
  for (const s of imageFeeds.value) {
    if (out.length >= MAX_TILES) break;
    out.push({ camera: s, mode: 'image' });
  }
  return out;
});

const liveCount = computed(
  () => [...statuses.value.values()].filter((s) => s === 'live').length,
);

function frameUrl(camera) {
  const params = new URLSearchParams({
    label: camera.name || camera.id,
    city: camera.city || '',
    ts: String(Math.floor(Date.now() / 15000)),
  });
  return `/api/cctv/frame/${encodeURIComponent(camera.id)}?${params.toString()}`;
}

function mediaUrl(camera) {
  return `/api/cctv/media/${encodeURIComponent(camera.id)}?ts=${Math.floor(Date.now() / 15000)}`;
}

function setStatus(cameraId, status) {
  if (statuses.value.get(cameraId) === status) return;
  statuses.value.set(cameraId, status);
}

/** The badge word for a tile's status; literals so i18n can see each one. */
function statusLabel(status) {
  if (status === 'live') return t('LIVE');
  if (status === 'offline') return t('OFFLINE');
  return t('CONNECTING');
}

/**
 * Release a key's playback. Safe to call twice: the ref is handed `null` on
 * unmount and `@vue:unmounted` reports the same teardown.
 * @param {string} key - Grid keys are the camera id; the expanded view adds a
 *   prefix so both can hold one camera at once.
 */
function release(key) {
  const held = media.get(key);
  if (!held) return;
  media.delete(key);
  held.dispose();
}

/**
 * Bind a tile's playback once its element exists. Idempotent per element:
 * Vue calls the ref on every patch, and mutating render state there would
 * recurse forever.
 * @param {string} key - Unique per mounted element (see `release`).
 * @param {{camera: Object, mode: string}} tile - The tile being bound.
 * @param {HTMLVideoElement|HTMLImageElement|null} el - Element, or null on
 *   unmount.
 */
function attach(key, tile, el) {
  if (!el) {
    release(key);
    return;
  }
  const held = media.get(key);
  if (held && held.el === el) return;
  held?.dispose();

  const { camera, mode } = tile;
  const id = camera.id;
  // The wall tile keeps its badge while the expanded view re-binds the same
  // camera, so a second attach only reports "connecting" from unknown.
  if (statuses.value.get(id) !== 'live') setStatus(id, 'connecting');

  if (mode === 'video') {
    el.muted = true;
    el.playsInline = true;
    const onLive = () => setStatus(id, 'live');
    const onFail = () => setStatus(id, 'offline');
    el.addEventListener('loadedmetadata', onLive);
    el.addEventListener('playing', onLive);
    el.addEventListener('error', onFail);
    const playback = attachCctvVideo(el, mediaUrl(camera), camera.feedType, {
      onFailure: onFail,
    });
    media.set(key, {
      el,
      dispose: () => {
        el.removeEventListener('loadedmetadata', onLive);
        el.removeEventListener('playing', onLive);
        el.removeEventListener('error', onFail);
        playback?.dispose?.();
      },
    });
    return;
  }

  const onLoad = () => setStatus(id, 'live');
  const onErr = () => setStatus(id, 'offline');
  el.addEventListener('load', onLoad);
  el.addEventListener('error', onErr);
  // The first frame arrives now; the interval only keeps it fresh.
  el.src = frameUrl(camera);
  const isExpanded = key.startsWith(EXPANDED_PREFIX);
  const refresh = setInterval(() => {
    if (document.hidden) return;
    // While one element is enlarged it alone refreshes that camera.
    if (!isExpanded && expandedId.value === id) return;
    el.src = frameUrl(camera);
  }, 15000);
  media.set(key, {
    el,
    dispose: () => {
      clearInterval(refresh);
      el.removeEventListener('load', onLoad);
      el.removeEventListener('error', onErr);
    },
  });
}

/** A stable ref per tile, so Vue never swaps the function out from under us. */
function tileRef(tile) {
  const key = tile.camera.id;
  let fn = refFns.get(key);
  if (!fn) {
    fn = (el) => attach(key, tile, el);
    refFns.set(key, fn);
  }
  return fn;
}

/** The enlarged view's ref, keyed apart from the wall tile it mirrors. */
function expandedRef(tile) {
  const key = EXPANDED_PREFIX + tile.camera.id;
  let fn = refFns.get(key);
  if (!fn) {
    fn = (el) => attach(key, tile, el);
    refFns.set(key, fn);
  }
  return fn;
}

async function load() {
  loading.value = true;
  failed.value = false;
  try {
    const resp = await fetch('/api/cctv/sources', { cache: 'no-store' });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const payload = await resp.json();
    if (!Array.isArray(payload?.sources)) throw new Error('Malformed sources');
    sources.value = payload.sources;
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}

function expand(cameraId) {
  expandedId.value = cameraId;
}
function collapse() {
  expandedId.value = null;
}

const expandedTile = computed(() =>
  visibleTiles.value.find((tile) => tile.camera.id === expandedId.value) || null,
);

/**
 * The wall owns Escape while it is open, ahead of the dashboard's own
 * shortcuts: capture phase so nothing downstream acts on the same key.
 */
function onKey(event) {
  if (event.key !== 'Escape' || event.isComposing) return;
  event.preventDefault();
  event.stopPropagation();
  if (expandedId.value) collapse();
  else props.onClose();
}
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', onKey, true);
  onBeforeUnmount(() => document.removeEventListener('keydown', onKey, true));
}

load();
</script>

<template>
  <section class="cctv-grid" role="region" :aria-label="t('GOD\'S EYE / LIVE CCTV')">
    <header class="cctv-grid__head">
      <div class="cctv-grid__title">
        <UiIcon name="videocam" :size="null" />
        <strong>{{ t("GOD'S EYE / LIVE CCTV") }}</strong>
        <span class="cctv-grid__count">
          {{ t('{live} / {total} LIVE', { live: liveCount, total: visibleTiles.length }) }}
        </span>
      </div>
      <div class="cctv-grid__actions">
        <span class="cctv-grid__sub">{{ t('AUTHORIZED PUBLIC CAMERA FEEDS') }}</span>
        <UiCloseButton glyph="icon" :label="t('Close')" @click="onClose" />
      </div>
    </header>

    <p v-if="loading" class="cctv-grid__note">{{ t('Loading camera feeds…') }}</p>
    <p v-else-if="failed" class="cctv-grid__note cctv-grid__note--error">
      {{ t('Could not load camera sources.') }}
    </p>
    <p v-else-if="!visibleTiles.length" class="cctv-grid__note">
      {{ t('No camera feeds available.') }}
    </p>

    <div v-else class="cctv-grid__wall">
      <article
        v-for="tile in visibleTiles"
        :key="tile.camera.id"
        class="cctv-grid__tile"
        :class="{ 'is-live': statuses.get(tile.camera.id) === 'live' }"
        tabindex="0"
        role="button"
        :aria-label="tile.camera.name || tile.camera.id"
        @click="expand(tile.camera.id)"
        @keydown.enter="expand(tile.camera.id)"
      >
        <div class="cctv-grid__tile-head">
          <span class="cctv-grid__tile-name">
            {{ tile.camera.name || tile.camera.id }}
          </span>
          <span
            class="cctv-grid__status"
            :class="'is-' + (statuses.get(tile.camera.id) || 'connecting')"
          >
            {{ statusLabel(statuses.get(tile.camera.id)) }}
          </span>
        </div>
        <div class="cctv-grid__tile-media">
          <video
            v-if="tile.mode === 'video'"
            :ref="tileRef(tile)"
            :data-camera-id="tile.camera.id"
            muted
            playsinline
            autoplay
          ></video>
          <img
            v-else
            :ref="tileRef(tile)"
            :data-camera-id="tile.camera.id"
            :alt="tile.camera.name || tile.camera.id"
          />
        </div>
        <footer class="cctv-grid__tile-foot">
          {{ tile.camera.city || tile.camera.provider || '' }}
        </footer>
      </article>
    </div>

    <Teleport to="body">
      <div
        v-if="expandedTile"
        class="cctv-grid__expanded"
        role="dialog"
        :aria-label="expandedTile.camera.name || t('Camera view')"
        @click.self="collapse"
      >
        <figure class="cctv-grid__expanded-card">
          <header class="cctv-grid__expanded-head">
            <UiIcon name="videocam" :size="null" />
            <strong>{{ expandedTile.camera.name || expandedTile.camera.id }}</strong>
            <span
              class="cctv-grid__status"
              :class="'is-' + (statuses.get(expandedTile.camera.id) || 'connecting')"
            >
              {{ statusLabel(statuses.get(expandedTile.camera.id)) }}
            </span>
            <UiCloseButton glyph="icon" :label="t('Close')" @click="collapse" />
          </header>
          <div class="cctv-grid__expanded-media">
            <video
              v-if="expandedTile.mode === 'video'"
              :key="expandedTile.camera.id"
              :ref="expandedRef(expandedTile)"
              muted
              playsinline
              autoplay
              controls
            ></video>
            <img
              v-else
              :key="expandedTile.camera.id"
              :ref="expandedRef(expandedTile)"
              :alt="expandedTile.camera.name || expandedTile.camera.id"
            />
          </div>
          <figcaption class="cctv-grid__expanded-foot">
            {{ [expandedTile.camera.city, expandedTile.camera.provider]
              .filter(Boolean)
              .join(' · ') }}
          </figcaption>
        </figure>
      </div>
    </Teleport>
  </section>
</template>
