import { touchDevice } from '../game/quality';
import { TouchControls } from './TouchControls';
import { useState, type CSSProperties } from 'react';
import { cameras, subjects, useGameStore } from '../state/gameStore';

export function CameraControls() {
  const camera = useGameStore((s) => s.camera);
  const subject = useGameStore((s) => s.subject);
  return (
    <>
      <div className="light-controls cameras" role="group" aria-label="Camera">
        {cameras.map((mode, index) => (
          <button
            type="button"
            key={mode}
            aria-pressed={mode === camera}
            title={mode + ' (' + (index + 1) + ')'}
            onClick={(e) => {
              useGameStore.getState().setCamera(mode);
              e.currentTarget.blur();
            }}
          >
            {mode}
          </button>
        ))}
      </div>
      {camera === 'Wildlife' && (
        <button
          type="button"
          className="animal-control"
          onClick={(e) => {
            useGameStore.getState().nextSubject();
            e.currentTarget.blur();
          }}
        >
          <span>{subjects[subject]}</span>
          <span>
            <kbd>N</kbd> Next animal
          </span>
        </button>
      )}
    </>
  );
}

const settings = [
  ['fov', 'Field of view', 27, 85, 1, '°'],
  ['exposure', 'Exposure', 0.3, 2.2, 0.01, '×'],
  ['focus', 'Focus distance', 1, 60, 0.5, ' m'],
  ['aperture', 'Lens blur', 0, 1, 0.01, ''],
] as const;

function Setting({
  config: [key, label, min, max, step, unit],
}: {
  config: (typeof settings)[number];
}) {
  const value = useGameStore((s) => s[key]);
  return (
    <div className="photo-setting">
      <label htmlFor={key}>
        {label}{' '}
        <output htmlFor={key}>
          {key === 'aperture' ? Math.round(100 * value) + '%' : value + unit}
        </output>
      </label>
      <input
        type="range"
        id={key}
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        className="wave-slider"
        style={
          {
            '--wave-progress': ((value - min) * 100) / (max - min) + '%',
          } as CSSProperties
        }
        onChange={(event) =>
          useGameStore.setState({ [key]: event.currentTarget.valueAsNumber })
        }
        onPointerUp={(event) => event.currentTarget.blur()}
      />
    </div>
  );
}

export function PhotoHud() {
  const [open, setOpen] = useState(false);
  const locked = useGameStore((s) => s.pointerLocked);
  const mobile = touchDevice && !locked;
  return (
    <div
      className={
        mobile
          ? 'hud mobile photo'
          : locked
            ? 'hud photo hud--playing'
            : 'hud photo'
      }
    >
      {mobile && (
        <>
          <button
            className="menu-toggle"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? 'Close ×' : 'Settings'}
          </button>
          {!open && (
            <>
              <button
                className="menu-toggle photo-back"
                onClick={useGameStore.getState().togglePhoto}
              >
                Exit
              </button>
              <button
                className="menu-toggle shutter"
                onClick={useGameStore.getState().savePhoto}
              >
                Save photo
              </button>
              <TouchControls />
            </>
          )}
        </>
      )}
      <section
        hidden={mobile && !open}
        className="sea-panel"
        aria-label="Photo mode"
      >
        <div className="sea-panel__header">
          <div>
            <span className="panel-kicker">Swell</span>
            <h2>Photo mode</h2>
          </div>
          <button
            type="button"
            className="exit-photo"
            onClick={useGameStore.getState().togglePhoto}
          >
            <kbd>P</kbd> Exit
          </button>
        </div>
        <CameraControls />
        {settings.map((config) => (
          <Setting key={config[0]} config={config} />
        ))}
        <button
          type="button"
          className="reset-button save-photo"
          onClick={(e) => {
            useGameStore.getState().savePhoto();
            e.currentTarget.blur();
          }}
        >
          Save photo　<kbd>Enter</kbd>
        </button>
      </section>
      <div className="capture-prompt">
        {locked
          ? 'Enter to save · Esc for settings'
          : 'Click to aim · H to hide controls · P to exit'}
      </div>
    </div>
  );
}
