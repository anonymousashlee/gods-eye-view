---
name: gods-eye-clarity-100
description: Blueprint of 100 OpenCode skill definitions for improving satellite and camera clarity in God's Eye View (CesiumJS, Vite, GLSL, Node proxy). Use as a reference catalog when tuning tiles, streams, shaders, CV, UI, backend, and verification workflows.
---

# God's Eye View — 100 Clarity Skills Blueprint

A consolidated catalog of 100 skill definitions (combining community skills and custom domain skills) for improving satellite and camera clarity in God's Eye View.

## 1. CesiumJS & 3D Tile Rendering (1–15)
1. cesium-tile-lod-tuning — Adjust maximumScreenSpaceError for higher-detail tiles at close range.
2. google-3d-tiles-integration — Optimize Google Photorealistic 3D Tiles quotas and fallbacks.
3. cesium-ion-imagery-switcher — Runtime switching between Bing Aerial, Esri, Sentinel layers.
4. terrain-exaggeration-calibration — Tune elevation meshes so camera projections sit flush.
5. tile-cache-preloading — Prefetch tiles along camera movement vector.
6. retina-hidpi-canvas-scaling — Configure viewer.resolutionScale for 4K/Retina.
7. cesium-frustum-culling-optimizer — Prioritize GPU memory for foreground tiles.
8. dynamic-fog-and-atmosphere-clear — Strip haze/Rayleigh scattering at low altitudes.
9. geostationary-overlay-blending — Improve alpha blending on weather cloud layers.
10. wms-wmts-custom-layer-loader — Hook high-res regional orthophoto endpoints.
11. 3d-building-mesh-sharpening — Tune normals/lighting on extruded meshes.
12. elevation-clamping-fix — Prevent markers/polygons clipping underground.
13. webgl2-anisotropic-filtering — Enable max anisotropic texture filtering.
14. tile-request-throttling-manager — Batch/prioritize tile requests.
15. offline-mbtiles-server-setup — Serve local high-res MBTiles/PMTiles.

## 2. Camera & CCTV Stream Clarity (16–30)
16. hls-adaptive-bitrate-lock — Lock hls.js to highest resolution variant.
17. webrtc-low-latency-stream-handler — Upgrade JPEG feeds to WebRTC/RTSP-to-WS.
18. ffmpeg-proxy-transcoder — Transcode legacy MJPEG/RTSP to H.264 in proxy.
19. camera-viewshed-projection-align — Calibrate FOV/pitch/yaw/roll for texture mapping.
20. cctv-aspect-ratio-correction — Fix stretched municipal feeds.
21. lens-distortion-undistort-shader — Barrel/pincushion correction for fisheye.
22. stale-frame-watchdog — Detect frozen feeds and auto-reconnect.
23. stream-buffer-de-jitter — Smooth choppy frame rates via interpolation.
24. multi-camera-pip-grid — Full-res picture-in-picture modal.
25. custom-rtsp-source-pack-builder — Scaffold JSON source packs for HD IP cameras.
26. cors-media-proxy-hardening — Prevent proxy compression/downscaling.
27. camera-frustum-clipping-plane — Adjust near/far to stop Z-fighting.
28. thumbnail-to-hd-stream-upgrade — Load low-res preview, hot-swap to HD.
29. ptz-camera-metadata-parser — Parse PTZ telemetry for viewshed cones.
30. night-ir-camera-auto-contrast — Normalize black/white on IR night feeds.

## 3. GLSL Shaders & Image Post-Processing (31–45)
31. glsl-unsharp-mask-filter — Custom PostProcessStage unsharp mask.
32. glsl-cas-contrast-adaptive-sharpening — AMD FidelityFX CAS in WebGL.
33. glsl-bilateral-denoise-shader — Remove JPEG/mosquito noise.
34. glsl-clahe-local-contrast — Adaptive histogram equalization.
35. glsl-de-haze-atmospheric-filter — Dark-channel prior dehazing.
36. glsl-thermal-flir-palette-tuning — Refine FLIR false-color edges.
37. glsl-nvg-phosphor-grain-control — Reduce scanline/phosphor noise in NVG.
38. glsl-crt-scanline-bypass — 1:1 pixel bypass on popups.
39. glsl-chromatic-aberration-removal — Clean color fringing.
40. glsl-gamma-exposure-balancer — Real-time brightness/gamma/saturation.
41. glsl-edge-enhancement-sobel — Sobel edge overlay for footprints/roads.
42. webgl-fxaa-msaa-antialiasing — Configure MSAA.
43. shader-uniform-live-tuner — Expose GLSL params to debug UI.
44. hdr-tone-mapping-adjustment — Tune HDR exposure.
45. custom-postprocess-pipeline-composer — Chain denoise/sharpen/grade without FPS loss.

## 4. Super-Resolution & Computer Vision (46–60)
46. onnx-webgpu-esrgan-upscaler — Real-ESRGAN in-browser via WebGPU.
47. tensorflowjs-low-light-enhancer — Zero-DCE low-light brightening.
48. opencv-wasm-stabilizer — Optical-flow stabilization in WASM.
49. replicate-api-image-upscaler — On-demand enhance snapshot via Replicate.
50. yolo-webgpu-object-highlighting — Bounding boxes for vehicles/ships/planes.
51. ocr-license-plate-blur-compliance — Anonymization-aware upscaling.
52. temporal-frame-averaging — Stack frames to reduce sensor noise.
53. cloud-mask-segmentation — Hide thick cloud patches.
54. motion-heatmap-overlay — Pixel-diff traffic flow visualization.
55. satellite-pansharpening-pipeline — Panchromatic + multispectral fusion.
56. edge-ai-worker-offloading — Move pixel ops to Web Workers.
57. webcodecs-hardware-decoding — VideoDecoder API for frame extraction.
58. smart-crop-zoom-interpolator — Lanczos resampling for digital zoom.
59. horizon-leveling-auto-rotate — Level tilted streams via vanishing points.
60. artifact-aware-deblocking — Smooth H.264 macroblock boundaries.

## 5. UI, HUD & Visual Hierarchy (61–75)
61. frontend-design — Clean tactical UI and layout clarity.
62. improve-ui — Audit visual clutter and streamline HUD.
63. hud-declutter-minimal-mode — "Clean Optics" toggle.
64. label-collision-and-lod-declutter — Prevent label overlap.
65. reticle-feathering-and-mask-tuning — Refine keyhole vignette masks.
66. crisp-vector-svg-iconography — SDF icons in Cesium.
67. responsive-split-screen-inspector — Dock feeds beside globe.
68. typography-legibility-hi-dpi — Tune HUD fonts/shadows/contrast.
69. layer-opacity-quick-sliders — Instant opacity controls.
70. keyboard-shortcut-optics-preset — Hotkeys for Daylight/FLIR/NVG/Raw.
71. webgl-canvas-screenshot-exporter — Lossless PNG capture.
72. accessibility-high-contrast-hud — Readable overlays on bright terrain.
73. smooth-camera-flyto-easing — Prevent motion blur during zoom.
74. telemetry-drawer-collapsible — Tuck metadata away.
75. design-system-token-consolidation — Standardize glassmorphism blur.

## 6. Backend Data Proxy, APIs & Performance (76–90)
76. nodejs-stream-proxy-optimizer — Relay streams without re-encoding loss.
77. api-key-quota-and-fallback-router — Fall back between tile providers.
78. redis-tile-and-snapshot-cache — Cache tiles/snapshots locally.
79. geojson-spatial-indexing-rtree — RBush indexing for 60 FPS.
80. websocket-backpressure-handler — Drop stale telemetry packets.
81. overpass-api-query-modernizer — Avoid rate-limited OSM endpoints.
82. adsb-ais-dead-reckoning-smoother — Interpolate vehicle positions.
83. mcp-server-tool-exposure — Expose camera/shader controls as MCP tools.
84. browser-gpu-memory-profiler — Fix WebGL leaks.
85. vite-bundle-and-worker-splitter — Split heavy libs into async chunks.
86. rate-limit-exponential-backoff — Prevent provider throttling.
87. env-secret-and-key-validator — Verify API keys on startup.
88. docker-local-deployment-pack — Containerize app and proxies.
89. bandwidth-adaptive-layer-loader — Pause background layers during video.
90. telemetry-mock-replay-harness — Record/replay feeds for offline testing.

## 7. OpenCode Engineering & Verification Workflows (91–100)
91. systematic-debugging — Isolate blurriness source.
92. writing-plans — Break upgrades into milestones.
93. verification-before-completion — Require screenshot diffs/FPS benchmarks.
94. code-change-verification — Run build/typecheck/preview after edits.
95. using-git-worktrees — Test in isolated worktrees.
96. dispatching-parallel-agents — Run frontend/backend upgrades in parallel.
97. requesting-code-review — Audit shaders/WebGL for bottlenecks.
98. receiving-code-review — Validate fixes against frame-time metrics.
99. ask-questions-if-underspecified — Clarify hardware/APIs before rewrites.
100. skill-creator — Package clarity workflow into reusable skill.