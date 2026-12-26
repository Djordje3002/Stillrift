# Stillrift

**Three rooms seen through a virtual window.** Move your cursor or lean in front of the camera. The distant door follows your line of sight as the nearby walls slide past it.

[**Open Stillrift on GitHub Pages ↗**](https://djordje3002.github.io/Stillrift/)

[![Foundry, a sunlit industrial hall with a red steel door](foundry.jpg)](https://djordje3002.github.io/Stillrift/)

## Try it

Open the demo on a laptop, switch to fullscreen and select **Head tracking → Enable camera**. Start centered, wait for the tracking indicator, then lean slowly to either side while looking at the far door. Move closer to push the view forward.

| Control | Action |
| --- | --- |
| Mouse or touch drag | Look around |
| Scroll or ↑ ↓ | Move forward and back in pointer mode |
| Thumbnails or ← → | Travel between rooms |
| Home | Recenter the view or recalibrate tracking |
| F | Toggle fullscreen where supported |
| Esc or Stop tracking | Release the camera |
| Sound | Toggle procedural ambient noise |

## Three spatial studies

| 01 · Foundry | 02 · Atrium | 03 · Vault |
| --- | --- | --- |
| ![Abandoned factory](foundry.jpg) | ![Overgrown glasshouse](atrium.jpg) | ![Flooded concrete vault](vault.jpg) |
| Floating dust and pendant lamps | Sunlit leaves under iron arches | Rippling reflections under red light |

## How the illusion works

Each room starts with an original AI-generated architectural image. A hand-calibrated WebGL 2 mesh gives the walls, ceiling, floor and back wall different depths. The vertex shader projects the room through a stationary screen as the viewer moves. The Foundry lamps have separate geometry, and a fragment shader animates the water in Vault.

Movement is intentionally bounded. The camera can shift within the window and push in, but unseen areas behind the walls are outside the scene. A CSS perspective fallback handles local file previews and devices without WebGL 2. The reduced-motion setting disables idle movement, particles and travel transitions.

## Camera and privacy

The default interaction requires no camera. Opting in loads [MediaPipe Face Detector](https://ai.google.dev/edge/mediapipe/solutions/vision/face_detector/web_js) from jsDelivr and model weights from Google storage. Tracking uses the position and size of a face in the live video. Frames stay on the device. The app does not record video, request microphone access or send tracking data to a server. Switching tabs stops the camera.

## Run locally

No install or build step is needed. From the project directory run

```sh
python3 -m http.server 8080
```

Open [localhost:8080](http://localhost:8080). For camera access use localhost or HTTPS, a browser with camera support, and an internet connection for the optional detector.

The project deploys directly from the root of the main branch on GitHub Pages. The renderer lives in [space.js](space.js), with input, tracking, transitions and room tone in [app.js](app.js).
