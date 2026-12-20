import { secrets } from '../game/environment/secrets';
import { riding, rings } from '../game/ocean/current';
import { Journal, DiscoveryNotice } from './Journal';
import { PipControls } from './PipControls';
import { TouchControls } from './TouchControls';
import { levels, touchDevice, useQuality } from '../game/quality';
import { useState, useMemo, type CSSProperties } from 'react';

import { MAX_WAVE_HEIGHT, MIN_WAVE_HEIGHT } from '../game/ocean/waves';
import { useShortcuts } from '../game/input/useKeyboard';
import { skies, skyTime, skyWeather } from '../game/environment/skyEvents';
import { forecasts } from '../game/environment/weather';
import { times } from '../game/environment/light';
import { CameraControls, PhotoHud } from './CameraControls';
import { subjects, useGameStore } from '../state/gameStore';

function seaStateLabel(height: number): string {
  if (height < 0.7) return 'Calm';
  if (height < 1.65) return 'Open water';
  if (height < 2.75) return 'Rough';
  return 'Storm swell';
}

export function Hud() {
  useShortcuts();
  const [open, setOpen] = useState(false);
  const preference = useQuality((s) => s.preference);
  const automatic = useQuality((s) => s.automatic);
  const skyMode = useGameStore((s) => s.skyMode);
  const forecast = useGameStore((state) =>
    skyWeather(state.skyMode, state.forecast),
  );
  const location = useGameStore((state) => state.location);
  const hidden = useGameStore((state) => state.hidden);
  const sound = useGameStore((state) => state.sound);
  const toggleSound = useGameStore((state) => state.toggleSound);
  const time = useGameStore((state) => skyTime(state.skyMode, state.timeOfDay));
  const depth = useGameStore((state) => state.depth);
  const waveHeight = useGameStore((state) => state.waveHeight);
  const setWaveHeight = useGameStore((state) => state.setWaveHeight);
  const pointerLocked = useGameStore((state) => state.pointerLocked);
  const requestReset = useGameStore((state) => state.requestReset);
  const wavePercentage = useMemo(
    () =>
      ((waveHeight - MIN_WAVE_HEIGHT) / (MAX_WAVE_HEIGHT - MIN_WAVE_HEIGHT)) *
      100,
    [waveHeight],
  );

  const journal = useGameStore((s) => s.journal);
  const count = useGameStore((s) => s.discoveries.length);
  const toggleJournal = useGameStore((s) => s.toggleJournal);
  const giant = useGameStore((s) => s.giantCue);
  const current = useGameStore((s) => s.currentCue);
  const target = rings[useGameStore((s) => s.nextRing)];
  const hits = useGameStore((s) => s.rings);
  const pip = useGameStore((s) => s.pipMode);
  const racing = useGameStore((s) => s.pipRace);
  const pipCue = useGameStore((s) => s.pipCue);
  const guide = useGameStore((s) => s.guideCue);
  const surf = useGameStore((s) => s.surfCue);
  const outer = useGameStore((s) => s.outerRide);
  const carves = useGameStore((s) => s.carves);
  const airs = useGameStore((s) => s.airs);
  const trick = useGameStore((s) => s.trick);
  const meters = useGameStore((s) => s.rideMeters);
  const activity = useGameStore((s) => s.activity);
  const ledge = useGameStore((s) => s.ledge);
  const camera = useGameStore((s) => s.camera);
  const subject = useGameStore((s) => s.subject);
  const photo = useGameStore((s) => s.photo);
  if (journal) return <Journal />;
  if (hidden) return null;
  if (photo) return <PhotoHud />;
  const flying = camera === 'Free';
  const watching = camera === 'Wildlife';
  const ready = ledge && !flying && !watching;
  const mobile = touchDevice && !pointerLocked;
  const surfHint =
    !flying &&
    !watching &&
    surf &&
    {
      wash: mobile ? 'Wipeout · Hold Rise' : 'Wipeout · Hold Space to surface',
      wait: 'Float here for the next wave',
      lineup: mobile
        ? 'Push forward + Sprint toward shore'
        : 'Hold W + Shift toward shore',
      catch: mobile
        ? 'Sprint now · Push forward'
        : 'Catch the wave · W + Shift',
      ride:
        trick === 'glide'
          ? mobile
            ? 'Steer with the stick · Dive to exit'
            : 'Hold forward · C to dive'
          : trick === 'roll'
            ? 'Barrel roll · Keep swimming forward'
            : trick === 'air'
              ? 'Airborne · Keep forward for landing'
              : trick === 'ready'
                ? mobile
                  ? 'Tap Rise · Steer to roll'
                  : 'Space to jump · Add A or D to roll'
                : trick === 'reverse'
                  ? mobile
                    ? 'Steer the other way to charge a leap'
                    : 'Cut back the other way · Hold W'
                  : mobile
                    ? 'Steer left then right · Dive to exit'
                    : 'Hold W · Link A and D turns · C to dive',
      calm: 'Raise wave height to surf',
      finish: mobile
        ? 'Ride complete · Menu to retry'
        : outer
          ? 'Ride complete · X to go again'
          : 'Ride complete · F to go again',
    }[surf];
  const currentHint =
    !flying &&
    !watching &&
    current &&
    {
      ready: mobile
        ? 'Push forward to catch the current'
        : 'W · Catch the current',
      ride: target?.side
        ? target.side < 0
          ? mobile
            ? 'Steer left · Dive to exit'
            : 'A · Left ring · C to exit'
          : mobile
            ? 'Steer right · Dive to exit'
            : 'D · Right ring · C to exit'
        : mobile
          ? 'Steer through rings · Dive to exit'
          : 'A / D · Steer through gold rings · C to exit',
      lift: mobile
        ? 'Hold Rise for a higher launch'
        : 'Hold Space for a higher launch',
      air:
        waveHeight < 0.43
          ? 'Splashdown at Sunset break'
          : mobile
            ? 'Push forward to catch a wave'
            : 'Hold W to catch the next wave',
      land:
        surf === 'calm'
          ? 'Raise wave height to surf'
          : mobile
            ? 'Forward to surf · Menu to retry'
            : 'Hold W to surf · J to retry',
    }[current];
  const giantHint =
    giant &&
    {
      listen: mobile
        ? 'Push forward · Dive to exit'
        : 'W · Follow the whale song · C to exit',
      catch: 'Slip into the wake behind her tail',
      glide: mobile
        ? 'Steer beside the calf · Dive to exit'
        : 'A / D · Ride the wake · C to exit',
      rise: 'She’s rising · Watch the surface',
      breach: 'Humpback breach',
      calf: 'Watch the calf come up for air',
    }[giant];
  const hint =
    giantHint ||
    (!watching && !flying && !racing && pipCue) ||
    (surf === 'ride' && surfHint) ||
    currentHint ||
    surfHint ||
    (!flying && !watching && guide);
  const status = watching
    ? subjects[subject]
    : giant
      ? 'Swimming with Giants'
      : flying
        ? 'Free camera'
        : current && current !== 'ready' && surf !== 'ride'
          ? `${current === 'air' ? 'Launch' : current === 'land' ? 'Finish' : 'Rings'} · ${hits}/${rings.length}`
          : surf === 'ride' || surf === 'finish'
            ? `${outer ? 'Monster swell' : 'Bodysurfing'} · ${meters} m`
            : activity !== 'Swimming'
              ? activity
              : depth
                ? depth.toFixed(1) + ' m deep'
                : 'Surface';
  return (
    <div
      className={
        mobile ? 'hud mobile' : pointerLocked ? 'hud hud--playing' : 'hud'
      }
    >
      <DiscoveryNotice />
      {trick !== 'glide' &&
        (surf === 'ride' || surf === 'finish') &&
        !watching &&
        !flying && (
          <div className="surf-stats">
            <span>
              {carves} {carves === 1 ? 'carve' : 'carves'}
            </span>
            <span className={trick === 'ready' ? 'charged' : ''}>
              {trick === 'ready'
                ? 'Launch ready'
                : trick === 'roll'
                  ? 'Barrel roll'
                  : trick === 'air'
                    ? 'In flight'
                    : airs + ' landed'}
            </span>
          </div>
        )}
      <header className="brand" aria-label="Swell ocean study">
        <span className="brand__eyebrow">Pacific Ocean</span>
        <h1>Swell</h1>
        <span className="brand__edition">{status}</span>
      </header>

      {!flying && !watching && (!mobile || !open) && <PipControls />}
      {mobile && (
        <>
          <button
            className="menu-toggle"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? 'Close ×' : 'Menu ☰'}
          </button>
          {!open && <TouchControls />}
          {!open && (
            <div className="touch-location">
              {ready ? 'Jump to dive from the lookout' : hint || location}
            </div>
          )}
        </>
      )}
      <section
        hidden={
          mobile
            ? !open
            : !!giant || surf === 'ride' || riding(current) || pip !== 'away'
        }
        className="sea-panel"
        aria-labelledby="sea-state-title"
      >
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
          onPointerUp={(event) => event.currentTarget.blur()}
        />
        <div className="slider-scale" aria-hidden="true">
          <span>Calm</span>
          <span>Severe</span>
        </div>

        <div className="light-controls" role="group" aria-label="Time of day">
          {times.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === time}
              onClick={(event) => {
                useGameStore.setState({
                  timeOfDay: option,
                  skyMode: 'Natural',
                });
                event.currentTarget.blur();
              }}
            >
              {option}
            </button>
          ))}
        </div>
        <div
          className="light-controls forecasts"
          role="group"
          aria-label="Weather"
        >
          {forecasts.map((mode) => (
            <button
              type="button"
              title={mode === 'Auto' ? 'Passing showers (Y)' : mode + ' (Y)'}
              key={mode}
              aria-pressed={mode === forecast}
              onClick={(e) => {
                useGameStore.setState({ forecast: mode, skyMode: 'Natural' });
                e.currentTarget.blur();
              }}
            >
              {mode}
            </button>
          ))}
        </div>
        <div
          className="light-controls sky-events"
          role="group"
          aria-label="Sky events"
        >
          {skies.map((mode) => (
            <button
              type="button"
              key={mode}
              aria-pressed={mode === skyMode}
              title={
                mode === 'Natural'
                  ? 'Restore natural sky events (Z)'
                  : mode + ' preview (Z)'
              }
              onClick={(e) => {
                useGameStore.setState({ skyMode: mode });
                setOpen(false);
                e.currentTarget.blur();
              }}
            >
              {mode}
            </button>
          ))}
        </div>
        <CameraControls />
        <div className="panel-divider" />

        {mobile && (
          <>
            <span className="panel-kicker">
              Graphics · {preference === 'Auto' ? automatic : preference}
            </span>
            <div className="light-controls" role="group" aria-label="Graphics">
              {(['Auto', ...levels] as const).map((option) => (
                <button
                  key={option}
                  aria-pressed={preference === option}
                  onClick={() => useQuality.setState({ preference: option })}
                >
                  {option}
                </button>
              ))}
            </div>
            <p>
              Drag the ocean to look around. Use the left stick to move and hold
              Sprint for speed.
            </p>
          </>
        )}
        {!mobile && !watching && (
          <div className="control-grid">
            <span>
              <kbd>WASD</kbd> or <kbd aria-label="Arrow keys">← ↑ ↓ →</kbd>{' '}
              {flying ? 'Fly' : activity === 'Walking' ? 'Walk' : 'Move'}
            </span>
            <span>
              <kbd>Mouse</kbd> {watching ? 'Orbit' : 'Look'}
            </span>
            <span>
              <kbd>C</kbd> {flying ? 'Descend' : 'Dive'}
            </span>
            <span>
              <kbd>Space</kbd> {ready ? 'Dive' : 'Rise'}
            </span>
            <span>
              <kbd>Shift</kbd> Sprint
            </span>
            <span>
              <kbd>R</kbd> Reset
            </span>
          </div>
        )}

        <div className="game-actions game-actions--tools">
          <button
            className="reset-button surf-button"
            type="button"
            title="Bodysurf at Sunset break (F)"
            onClick={(event) => {
              setOpen(false);
              requestReset('surf');
              event.currentTarget.blur();
            }}
          >
            <kbd>F</kbd> Surf
          </button>
          <button
            className="reset-button surf-button"
            type="button"
            title="Ride the Blue Rush current (J)"
            onClick={(event) => {
              setOpen(false);
              requestReset('current');
              event.currentTarget.blur();
            }}
          >
            <kbd>J</kbd> Rush
          </button>
          <button
            className="reset-button"
            type="button"
            aria-label="Ocean sound"
            aria-pressed={sound === 'on'}
            title="Toggle sound (M)"
            onClick={(event) => {
              toggleSound();
              event.currentTarget.blur();
            }}
          >
            <kbd>M</kbd>{' '}
            {sound === 'on' ? 'Mute' : sound === 'off' ? 'Unmute' : 'Sound'}
          </button>
          <button
            className="reset-button"
            type="button"
            title="Open photo mode"
            onClick={() => {
              setOpen(false);
              useGameStore.getState().togglePhoto();
            }}
          >
            <kbd>P</kbd> Photo
          </button>
        </div>
        <button
          type="button"
          className="reset-button monster-button"
          title="Ride Monster Swells at Outer Reef (X)"
          onClick={(event) => {
            setOpen(false);
            requestReset('monster');
            event.currentTarget.blur();
          }}
        >
          <kbd>X</kbd> Monster Swells
          <svg
            width="48"
            height="16"
            viewBox="0 0 48 16"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
          >
            <path d="M1 14C17 14 18 2 31 2Q38 2 40 8C32 3 28 14 46 14M13 14Q23 11 28 6M22 14L27 11" />
          </svg>
        </button>
        <div className="voyages">
          <button
            className="reset-button giants-button"
            type="button"
            title="Swim with humpbacks (U)"
            onClick={(event) => {
              setOpen(false);
              requestReset('giants');
              event.currentTarget.blur();
            }}
          >
            <kbd>U</kbd> Swimming with Giants
          </button>
          <button
            type="button"
            className="reset-button giants-button"
            aria-label="Ocean Journal"
            title="Ocean Journal (Q)"
            onClick={() => {
              setOpen(false);
              toggleJournal();
            }}
          >
            <kbd>Q</kbd> Journal · {count}/{secrets.length}
          </button>
        </div>
        <div className="game-actions game-actions--travel">
          <button
            className="reset-button"
            type="button"
            title="Start at East reef"
            onClick={(event) => {
              setOpen(false);
              requestReset('reef');
              event.currentTarget.blur();
            }}
          >
            <kbd>G</kbd> Reef
          </button>
          <button
            className="reset-button"
            type="button"
            title="Start at the island approach"
            onClick={(e) => {
              setOpen(false);
              requestReset('island');
              e.currentTarget.blur();
            }}
          >
            <kbd>I</kbd> Island
          </button>
          <button
            className="reset-button"
            type="button"
            title="Start in Pearl lagoon by the palm trail"
            onClick={(e) => {
              setOpen(false);
              requestReset('beach');
              e.currentTarget.blur();
            }}
          >
            <kbd>B</kbd> Beach
          </button>
          <button
            className="reset-button"
            type="button"
            aria-label="Reset position"
            onClick={(event) => {
              setOpen(false);
              requestReset();
              event.currentTarget.blur();
            }}
          >
            Reset
          </button>
        </div>
      </section>

      <div
        className={`capture-prompt ${ready || hint ? 'capture-prompt--dive' : pointerLocked ? 'capture-prompt--locked' : ''}`}
        aria-live="polite"
      >
        <span className="capture-prompt__dot" />
        {ready
          ? 'Space · Dive from North lookout'
          : hint ||
            (pip === 'friend' ? 'Swim together or choose a game' : '') ||
            (watching
              ? 'Mouse to orbit · N for next animal'
              : flying
                ? 'WASD or arrows to fly · Space up · C down'
                : location === 'Pearl lagoon' || location === 'White sand'
                  ? 'Follow the palm trail to the lookout'
                  : pointerLocked
                    ? 'Mouse captured · Esc to release'
                    : 'Click the ocean to take control')}
      </div>

      {pointerLocked && <div className="reticle" aria-hidden="true" />}

      <footer className="hud-footer">
        <span>
          Q · Journal　 H · Hide　 T · Light　 Y · Weather　 Z · Sky　 V ·
          Camera
        </span>
        <span className="hud-footer__coordinate">
          {location === 'Open water' && depth ? 'Below the waves' : location}
        </span>
      </footer>
    </div>
  );
}
