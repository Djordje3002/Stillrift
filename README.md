<h1 align="center">Stillrift</h1>

<p align="center">Look through a virtual window into three rooms. Move sideways and watch the near walls slide past the distant doorway.</p>

<p align="center"><a href="https://djordje3002.github.io/Stillrift/"><strong>Look through the window ↗</strong></a> &nbsp; · &nbsp; WebGL 2 · Motion parallax · Optional camera</p>

[![Foundry, a sunlit industrial hall with a red steel door](foundry.jpg)](https://djordje3002.github.io/Stillrift/)

## Try it without a camera

Choose **Head tracking → Preview without camera** for a ten-second demonstration. Keep your eye on the red door in Foundry, then open the top-left arrow and switch to Atrium. The same movement reveals how the foreground frames each space differently.

## Try it

Open the demo on a laptop, switch to fullscreen and select **Head tracking → Enable camera**. Start centered, wait for the tracking indicator, then lean slowly to either side while looking at the far door. Lean closer to widen the view through the window. To try the movement first, select **Head tracking → Preview without camera**. This loops a ten-second simulated head movement through the live filter and renderer.

| Control | Action |
| --- | --- |
| Mouse or touch drag | Look around |
| Scroll or ↑ ↓ | Move forward and back in pointer mode |
| Top-left arrow | Show or hide the three scenes. Choose a thumbnail to switch rooms. |
| ← → | Switch rooms directly, or move between previews while the menu is open |
| R or Home | Recenter the view or recalibrate tracking |
| F | Toggle fullscreen where supported |
| Esc | Close the scene menu, or stop tracking when the menu is closed |
| Sound | Toggle procedural ambient noise |

## Three spatial studies

| 01 · Foundry | 02 · Atrium | 03 · Vault |
| --- | --- | --- |
| ![Abandoned factory](foundry.jpg) | ![Overgrown glasshouse](atrium.jpg) | ![Flooded concrete vault](vault.jpg) |
| Floating dust and pendant lamps | Sunlit leaves under iron arches | Rippling reflections under red light |

## How the illusion works

Each room starts with an original AI-generated architectural image. A hand-calibrated WebGL 2 mesh gives the walls, ceiling, floor and back wall different depths. The vertex shader projects the room through a stationary screen as the viewer moves. Foundry uses twelve measured cross sections, independent hanging lamps and a recessed doorway, and a fragment shader animates the water in Vault.

Movement is intentionally bounded. The camera can shift within the window and push in, but unseen areas behind the walls are outside the scene. A CSS perspective fallback handles local file previews and devices without WebGL 2. The reduced-motion setting disables idle movement, particles and travel transitions.

## Camera and privacy

The default interaction requires no camera. Opting in loads [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js) from jsDelivr and model weights from Google storage. The app estimates eye position and distance from eye corners and temples, then calibrates against seven samples. A motion-sensitive filter steadies the view when you pause. A damped spring updates the viewpoint at display speed. Compatible browsers process one fresh frame at a time in a worker, with a main-thread fallback. Frames stay on the device. The app does not record video, request microphone access or send tracking data to a server. Switching tabs stops the camera.

## Run locally

No install or build step is needed. From the project directory run

```sh
python3 -m http.server 8080
```

Open [localhost:8080](http://localhost:8080). For camera access use localhost or HTTPS, a browser with camera support, and an internet connection for the optional detector.

The project deploys directly from the root of the main branch on GitHub Pages. The landmark measurement and motion filters live in [tracking.js](tracking.js). The renderer lives in [space.js](space.js), with input, tracking, transitions and room tone in [app.js](app.js).

[Look through the window ↗](https://djordje3002.github.io/Stillrift/) · [More interactive projects](https://github.com/Djordje3002#03--creative-development--3d)
