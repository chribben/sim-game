# Swell — First Playable Specification

Status: Approved implementation baseline
Date: 2026-07-31
Platform: Desktop web
Working title: **Swell**

Implementation note: the first playable and an initial realism pass are now
complete. The realism pass adds a Blender-authored animated swimmer, coherent
directional swell, crest sharpening and foam, local water transmission, wake,
procedural clouds, and crest-aware camera clearance. A production character
art pass and environment content remain future phases.

## 1. Product summary

Swell is a third-person browser experience in which the player swims across an open ocean and changes the height of the waves in real time. The first playable should feel calm, tactile, and visually polished rather than behave like a scientific fluid simulation.

The central technical promise is that the visible water and the swimmer use the same analytic wave model. The swimmer must visibly rise, fall, and tilt with the surface instead of moving over an unrelated flat collision plane.

## 2. Goals

- Deliver a playable desktop web experience that boots directly into the ocean.
- Provide responsive keyboard swimming and a damped third-person mouse camera.
- Let the player adjust nominal wave height while playing.
- Render convincing open-ocean swell, ripples, sun reflections, foam, haze, and a readable horizon.
- Keep the swimmer synchronized with the rendered surface without GPU readback.
- Load a Blender-authored swimmer GLB with a resilient procedural fallback.
- Maintain a measured 60 FPS target on a modern desktop browser and GPU.

## 3. Non-goals for the first playable

- Diving or underwater gameplay.
- Physically accurate fluid dynamics.
- Breaking shoreline surf or wave diffraction around scenery.
- Multiplayer, accounts, cloud saves, or a backend.
- Boats, islands, beaches, wildlife, combat, objectives, or progression systems.
- Mobile and touch support.
- WebGPU-only rendering.
- A final production character model or motion-captured animation set.

## 4. Player experience

### Entry

The application opens to a full-screen ocean scene with a short title treatment, concise controls, and a clear invitation to click the scene to take control.

### Core interaction

1. Click the scene to capture the mouse.
2. Use WASD to swim relative to camera direction.
3. Move the mouse to orbit the camera.
4. Hold Shift for a faster stroke.
5. Change the wave-height slider at any time.
6. Observe the sea, swimmer, camera, and foam respond smoothly to the new conditions.

### Controls

| Input | Action |
| --- | --- |
| W / S | Swim forward / backward |
| A / D | Strafe left / right |
| Mouse | Look around |
| Shift | Faster stroke |
| Click canvas | Capture mouse |
| Escape | Release mouse |
| R | Reset swimmer and camera |

## 5. Functional requirements

### Ocean

- Render a camera-following, tessellated ocean patch large enough to meet the fogged horizon.
- Evaluate waves in world coordinates so repositioning the patch cannot make the pattern slide.
- Use six to eight directional height-wave components for large motion.
- Use the same wave parameters and clock in TypeScript and GLSL.
- Add GPU-only high-frequency ripples that do not affect gameplay.
- Shade the surface with deep-water color, Fresnel reflection, sky color, sun glitter, crest foam, and distance haze.
- Avoid planar reflection in v1; the open sky/environment supplies the reflected color.

### Wave control

- Expose a nominal wave-height range of 0.2–4.0 metres.
- Smooth changes over roughly 1.5 seconds rather than applying instantaneous jumps.
- Increase visible crest foam with height.
- Keep slopes within a playable range even at the maximum setting.

### Swimmer

- Use a human-scale Blender-authored rigged swimmer, while retaining a
  procedural fallback for loading failures.
- Provide idle/treading motion when stationary and a looping crawl-like stroke while moving.
- Scale animation speed with movement speed.
- Move horizontally with a responsive kinematic controller.
- Follow sampled ocean height with a damped vertical spring.
- Apply a limited portion of the sampled surface pitch and roll to the visual model.
- Keep movement state outside React render state.

### Camera

- Use a spring-damped chase camera controlled by mouse yaw and constrained pitch.
- Keep the horizon stable; do not inherit the swimmer's full wave rotation or bob.
- Interpolate camera position and target to avoid jitter.
- Keep the camera above the water surface in v1.
- Reset to a known safe state when R is pressed.

### Interface

- Present a polished but minimal overlay with title, state, wave-height control, and controls reminder.
- Keep controls usable while pointer lock is released.
- Show whether mouse control is active.
- Use semantic HTML and keyboard-accessible controls.
- Respect `prefers-reduced-motion` by reducing nonessential interface animation.

## 6. Visual direction

- Mood: expansive, serene, premium, lightly cinematic.
- Lighting: late-afternoon daylight with a low warm sun and cool blue atmosphere.
- Palette: deep navy and teal water, pale cyan horizon, warm ivory sunlight, restrained coral accent in the interface.
- Water: broad readable swells with fine ripple detail; no exaggerated mirror finish.
- Effects: restrained vignette-like UI framing, foam, wake, and haze. Bloom and depth of field are not required.
- Character: clean wetsuit silhouette with warm skin accents; intentionally stylized until replaced by final art.

## 7. Technical design

### Stack

- Vite
- TypeScript
- React
- Three.js through React Three Fiber
- Three.js addons for selected scene helpers
- Zustand for UI/settings state
- Vitest for deterministic ocean-model tests
- Playwright for browser-level interaction and WebGL smoke tests
- WebGL 2 via `WebGLRenderer`

Rapier is deliberately excluded until the experience contains solid environment collisions.

### Runtime boundaries

```text
keyboard + pointer input
          ↓
player controller ──────→ camera rig
          ↓
shared OceanModel.sample(x, z, time)
          ├─────────────→ swimmer height + normal
          └─────────────→ shader uniforms + GPU displacement
```

- `ocean/`: wave definitions, CPU sampling, shader source, water mesh.
- `player/`: input, kinematic movement, procedural model, animation.
- `camera/`: pointer-lock state and damped chase camera.
- `state/`: slow-changing application settings only.
- `ui/`: DOM overlay. No per-frame transforms pass through React state.

### Shared wave model

The first implementation uses vertical directional waves:

```text
h(x,z,t) = waveScale × Σ amplitudeᵢ × sin(kᵢ(directionᵢ · [x,z]) − speedᵢt + phaseᵢ)
```

Analytic derivatives provide the surface normal. TypeScript and GLSL use identical parameters, time, signs, and ordering. Full horizontal Gerstner displacement is deferred because exact gameplay sampling at a world-space point otherwise requires an inverse solve.

The nominal wave-height UI value maps to `waveScale`; it is an intuitive visual control rather than an oceanographic significant-wave-height measurement.

### Time and updates

- Use the R3F render clock as the shared visual/gameplay time source for v1.
- Clamp frame delta after tab suspension.
- Mutate refs in the frame loop rather than setting React state each frame.
- Smooth wave scale, player height, character rotation, and camera transforms independently.

### Asset pipeline

- Editable source assets live under `assets/source/` and are not served directly.
- Runtime models use binary glTF (`.glb`) under `public/models/`.
- One Blender unit equals one metre.
- The swimmer GLB contains looping `Float` and `Crawl` clips with root motion
  disabled; playback rate and blend weight follow movement speed.
- Blender 5.2 LTS is the pinned authoring version for this project.
- Blender MCP is not required.

## 8. Performance requirements

- Target 60 FPS at 1920×1080 on a modern desktop GPU.
- Remain usable at 30 FPS under reduced hardware conditions.
- Keep ocean vertex count and shader work bounded and measurable.
- Cap device pixel ratio to avoid unnecessary supersampling.
- Avoid per-frame allocations in the controller and camera loops where practical.
- Avoid GPU-to-CPU water readback.
- Avoid additional full-scene reflection or refraction passes in v1.
- Production build must complete without TypeScript errors or asset warnings.

## 9. Accessibility and resilience

- All configuration controls must be keyboard accessible.
- Text must maintain readable contrast over the scene.
- Pointer lock must always be escapable and its state clearly communicated.
- The experience must display a useful fallback message if WebGL 2 is unavailable.
- Losing focus or suspending the tab must not launch the swimmer or camera on resume.

## 10. Verification

### Automated

- Ocean height is zero when wave scale is zero.
- CPU sampling is deterministic for identical position, time, and settings.
- Normal vectors remain finite and normalized within tolerance.
- Increasing wave scale changes height linearly at a fixed sample.
- TypeScript compiles and the Vite production build succeeds.
- A browser smoke test exercises the wave control, movement input, reset, and
  checks for runtime or WebGL console errors.

### Manual acceptance criteria

- The application opens without console errors.
- Clicking the canvas captures mouse control; Escape releases it.
- WASD movement is relative to camera heading and feels responsive.
- The swimmer visibly follows wave crests and troughs without surface mismatch.
- Moving the wave slider changes the rendered ocean and swimmer response smoothly.
- The camera remains comfortable and does not mirror every wave oscillation.
- The procedural stroke visibly changes between idle and moving states.
- The horizon, water shading, sun reflection, and foam form a coherent visual scene.
- Reset returns the swimmer and camera to the initial state.

## 11. Delivery phases

1. **First playable — complete:** shared ocean model, shader, controls, camera,
   wave UI, fallback swimmer, and tests.
2. **Initial realism pass — complete:** Blender-authored swimmer GLB, authored
   animation clips, directional crest-shaped swell, wake, transmission, and
   crest-aware camera. Production character art and timed hand splashes remain.
3. **Environment pass:** distant landmarks, rocks/boat/shore, spatial audio, and Rapier collision where needed.
4. **Atmosphere pass:** weather presets, optional underwater transition, quality settings, and broader browser testing.
