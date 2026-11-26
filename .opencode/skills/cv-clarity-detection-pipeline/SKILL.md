---
name: cv-clarity-detection-pipeline
description: Browser-side clarity, super-resolution, and car/human detection pipeline for God's Eye View CCTV and satellite feeds. Use when enhancing low-res public camera frames, detecting vehicles/pedestrians, or wiring the CCTV clarity toggle.
---

# CV Clarity & Detection Pipeline

Implementation lives in `src/cv/clarityPipeline.js` (classical pixel ops + motion blob detection) and is wired into the live CCTV video surface in `src/ui/cctvVideo.js` / `src/ui/cctvPresentation.js`. Toggle via the **CLARITY + DETECT** button in the CCTV panel (stored in `localStorage['gev-cctv-clarity']`).

## Module API

- `enhanceImageData(imageData, settings)` — runs color constancy, adaptive gamma, CLAHE, median denoise, unsharp mask, dehaze.
- `processCanvas(canvas, settings, bgSubtractor)` — enhance + background subtraction + blob detection + overlay drawing. Returns boxes.
- `BackgroundSubtractor`, `detectBlobs`, `classifyBlob`, `drawDetections`.

## 100 Techniques (reference)

### 1. Spatial Super-Resolution & Upscaling (1–15)
Real-ESRGAN, SwinIR, EDSR, RCAN, SRCNN, Bicubic, Lanczos-3, BasicVSR++, EDVR, ESRGAN-Lite, ESPCN sub-pixel, FFT zero-padding, burst SR, BSRGAN, latent diffusion tiling. (Future: WebGPU/ONNX upsamplers.)

### 2. Denoising & Artifact Removal (16–30)
DnCNN, NAFNet, Restormer, NLM, bilateral, guided filter, BM3D, wavelet, median, temporal EMA, deblocking, deringing, chroma reconstruction, hot-pixel inpaint, TV denoising. Implemented: median filter, bilateral (planned), temporal EMA via BackgroundSubtractor.

### 3. Deblurring & Motion Compensation (31–42)
DeblurGAN-v2, MPRNet, Wiener, Richardson-Lucy, optical-flow deblur, unsharp mask (implemented), Laplacian, high-boost, shock filters, rolling-shutter rectification, stabilization, RIFE. Implemented: unsharp mask.

### 4. Low-Light / HDR / Contrast (43–58)
CLAHE (implemented), Zero-DCE, RetinexNet, EnlightenGAN, adaptive gamma (implemented), tone mapping, glare suppression, shadow recovery, histogram matching, Laplacian, S-curve, BLC, color constancy (implemented), false-color, AGC, vignetting.

### 5. Weather / Atmospheric (59–68)
Dark channel prior dehaze (implemented), AOD-Net, deraining, desnowing, turbulence, cirrus removal, sun glint, wet-reflection suppression, polarization, dust restoration.

### 6. Geometric Rectification (69–78)
Homography/Bird's-eye, undistortion, PnP pose, orthorectification, pansharpening, stitching, registration, vanishing point, metric scale, epipolar matching. (Planned.)

### 7. Detection / Segmentation / Tracking (79–100)
YOLOv8/v11, SAHI, RT-DETR, OBB, Mask R-CNN, SAM 2, ByteTrack, BoT-SORT, DeepSORT, MOG2/KNN background subtraction (implemented via BackgroundSubtractor), RAFT optical flow, pose estimation, crowd density, vehicle classification/attributes, trajectory prediction, Soft-NMS/WBF, anomaly detection, edge-guided refinement, TensorRT/ONNX quantization, WebGPU inference, foveated inference. Implemented: motion-blob detection + aspect-ratio classification (car/person).

## Extending

- Drop an ONNX/WebGPU model into `processCanvas` by replacing blob detection with model inference; keep the same box format `{x,y,w,h,area}` and `classifyBlob`/`drawDetections`.
- For number-plate OCR, crop each `car` box and run a text-recognition model (planned).
- All pixel ops operate on `ImageData`; safe to run in a worker for 60fps.