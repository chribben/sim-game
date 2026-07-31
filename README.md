# Swell

A desktop WebGL ocean-swimming study built with React, React Three Fiber, Blender, and a custom analytic water shader. The CPU swimmer controller and GPU ocean displacement share the same directional swell spectrum and clock.

The current realism pass includes a Blender-authored articulated swimmer, blended float/crawl animation, surface wake, procedural clouds, crest foam, local underwater transmission, and a wave-aware chase camera.

## Run locally

```sh
npm install
npm run dev
```

Then open `http://127.0.0.1:5173`.

## Controls

- Click the ocean to capture the mouse.
- WASD swims relative to the camera.
- Mouse controls the chase camera.
- Shift increases swim speed.
- Escape releases the mouse.
- R resets the swimmer and camera.

## Checks

```sh
npm test
npm run test:e2e
npm run build
```

`npm run build` produces a ChatGPT Sites-compatible Worker bundle in `dist/`.
The underlying static Vite build is available through `npm run build:web`.

## Assets

The swimmer is generated reproducibly from Blender primitives and an armature. Its editable source is `assets/source/swimmer.blend`; the web runtime loads `public/models/swimmer.glb` and retains an in-code fallback if loading fails.

Regenerate both files on macOS with Blender 5.2 LTS installed:

```sh
npm run asset:swimmer
```

The generator lives in `scripts/generate_swimmer.py`. Future editable Blender sources belong in `assets/source/`; exported runtime models belong in `public/models/` as binary glTF (`.glb`). Blender MCP is not required.

See [spec.md](./spec.md) for product scope, architecture, and acceptance criteria.
