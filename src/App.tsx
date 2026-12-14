import { useMemo } from 'react';

import { GameCanvas } from './game/GameCanvas';
import { Hud } from './ui/Hud';

function supportsWebGL2(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2');
    const supported = context !== null;
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return supported;
  } catch {
    return false;
  }
}

export default function App() {
  const hasWebGL2 = useMemo(supportsWebGL2, []);

  if (!hasWebGL2) {
    return (
      <main className="fallback">
        <div className="fallback__card">
          <span className="brand__eyebrow">Swell cannot start</span>
          <h1>WebGL 2 is unavailable</h1>
          <p>
            Open this experience in a WebGL 2 compatible browser with hardware
            acceleration enabled.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <GameCanvas />
      <Hud />
    </main>
  );
}
