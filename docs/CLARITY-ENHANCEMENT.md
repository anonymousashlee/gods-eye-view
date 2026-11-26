# Clarity enhancement (God's Eye View)

Live webcams and satellite feeds are enhanced in three layers:

## 1. Real-time video enhancement (live webcams)

- **GPU Video Super Resolution:** enable NVIDIA RTX Video Super Resolution (VSR)
  or AMD FidelityFX Super Resolution (FSR) in your graphics control panel to
  automatically sharpen and remove compression artifacts from browser-based
  streams (e.g. YouTube feeds on WorldCam).
- **In-app canvas pipeline:** the CCTV surface runs `src/cv/clarityPipeline.js`
  (`enhanceImageData` / `processCanvas`) which applies gray-world color
  constancy, adaptive gamma, CLAHE, median denoise, unsharp masking and dark-
  channel dehazing, plus motion-based car/person detection. Toggle with the
  **CLARITY + DETECT** button (stored in `localStorage['gev-cctv-clarity']`).
- **OpenCV / Python (offline):** CLAHE for haze removal, unsharp masking for
  edge clarity, and Real-ESRGAN / FSRCNN for upscaling frames.

## 2. Higher-resolution satellite imagery sources

- **Near-real-time (10–15 min):** Zoom Earth, NASA Worldview / GIBS.
- **Sharpest aerial (15–30 cm, aircraft):** Google Earth Pro, Bing Maps,
  Esri World Imagery (the default keyless basemap).
- **Commercial (up to 30 cm):** Maxar, Planet Labs, Airbus — via paid APIs or
  academic grants. Imaging sensor specs for these constellations live in
  `src/data/local_data/imaging_sensors/`.

## 3. AI image-enhancement prompting (still frames)

Avoid vague phrases like "add 100 skills" or "DSLR quality" (they make the AI
hallucinate fake faces, text or objects). Use specific restoration terms:

> "Denoise, remove video compression artifacts, sharpen edges, balance
> contrast, and restore natural lighting while preserving original details."

## References

- `src/cv/clarityPipeline.js`
- `src/render/cesium/effects.js` (SHARPEN_SHADER clarity stack)
- `src/maps/catalog.js` / `src/maps/defaultSources.js`
- `DATA_SOURCES.md`
