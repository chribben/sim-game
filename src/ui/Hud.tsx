import { useMemo, type CSSProperties } from 'react';

import {
  MAX_WAVE_HEIGHT,
  MIN_WAVE_HEIGHT,
} from '../game/ocean/waves';
import { useGameStore } from '../state/gameStore';

function seaStateLabel(height: number): string {
  if (height < 0.7) return 'Calm';
  if (height < 1.65) return 'Open water';
  if (height < 2.75) return 'Rough';
  return 'Storm swell';
}

export function Hud() {
  const waveHeight = useGameStore((state) => state.waveHeight);
  const setWaveHeight = useGameStore((state) => state.setWaveHeight);
  const pointerLocked = useGameStore((state) => state.pointerLocked);
  const requestReset = useGameStore((state) => state.requestReset);
  const wavePercentage = useMemo(
    () =>
      ((waveHeight - MIN_WAVE_HEIGHT) /
        (MAX_WAVE_HEIGHT - MIN_WAVE_HEIGHT)) *
      100,
    [waveHeight],
  );

  return (
    <div className="hud">
      <header className="brand" aria-label="Swell ocean study">
        <span className="brand__eyebrow">Interactive ocean study</span>
        <h1>Swell</h1>
        <span className="brand__edition">Desktop / WebGL 2</span>
      </header>

      <section className="sea-panel" aria-labelledby="sea-state-title">
        <div className="sea-panel__header">
          <div>
            <span className="panel-kicker">Sea state</span>
            <h2 id="sea-state-title">{seaStateLabel(waveHeight)}</h2>
          </div>
          <output className="wave-readout" htmlFor="wave-height">
            {waveHeight.toFixed(1)} <small>m</small>
          </output>
        </div>

        <label className="slider-label" htmlFor="wave-height">
          Wave height
        </label>
        <input
          id="wave-height"
          className="wave-slider"
          type="range"
          min={MIN_WAVE_HEIGHT}
          max={MAX_WAVE_HEIGHT}
          step={0.1}
          value={waveHeight}
          style={{ '--wave-progress': `${wavePercentage}%` } as CSSProperties}
          onChange={(event) => setWaveHeight(event.currentTarget.valueAsNumber)}
        />
        <div className="slider-scale" aria-hidden="true">
          <span>Calm</span>
          <span>Severe</span>
        </div>

        <div className="panel-divider" />

        <div className="control-grid">
          <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Swim</span>
          <span><kbd>Mouse</kbd> Look</span>
          <span><kbd>Shift</kbd> Sprint</span>
          <span><kbd>R</kbd> Reset</span>
        </div>

        <button className="reset-button" type="button" onClick={requestReset}>
          Reset position
        </button>
      </section>

      <div
        className={`capture-prompt ${pointerLocked ? 'capture-prompt--locked' : ''}`}
        aria-live="polite"
      >
        <span className="capture-prompt__dot" />
        {pointerLocked ? 'Mouse captured · Esc to release' : 'Click the ocean to take control'}
      </div>

      {pointerLocked && <div className="reticle" aria-hidden="true" />}

      <footer className="hud-footer">
        <span>Procedural water / shared surface model</span>
        <span className="hud-footer__coordinate">47° N · Open water</span>
      </footer>
    </div>
  );
}
