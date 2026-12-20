import { useEffect, useRef } from 'react';
import { secrets } from '../game/environment/secrets';
import { useGameStore } from '../state/gameStore';

export function Journal() {
  const ref = useRef<HTMLDialogElement>(null);
  const found = useGameStore((s) => s.discoveries);
  const toggle = useGameStore((s) => s.toggleJournal);
  useEffect(() => {
    const dialog = ref.current!;
    if (document.pointerLockElement) document.exitPointerLock();
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="journal"
      aria-labelledby="journal-title"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        toggle();
      }}
      onClick={(e) => {
        if (e.target === ref.current) toggle();
      }}
    >
      <div className="journal-page">
        <header>
          <div>
            <small>
              Pacific Ocean　 /　 {found.length} of {secrets.length} found
            </small>
            <h2 id="journal-title">Ocean Journal</h2>
          </div>
          <button type="button" onClick={toggle} aria-label="Close journal">
            ×
          </button>
        </header>
        <p>
          {found.length === secrets.length
            ? 'All six secrets found. Your field notes are complete.'
            : 'Follow the clues. Each discovery leaves a stamp in these pages.'}
        </p>
        <ol>
          {secrets.map((s, i) => {
            const known = found.includes(s.id);
            return (
              <li key={s.id} className={known ? 'charted' : ''}>
                <svg viewBox="0 0 52 52" aria-hidden="true">
                  <circle
                    cx="26"
                    cy="26"
                    r="25"
                    strokeDasharray={known ? undefined : '2 3'}
                  />
                  {known ? (
                    <path transform="translate(5 5) scale(.875)" d={s.mark} />
                  ) : (
                    <path d="M20 21a6 6 0 1 1 10 5q-4 3-4 6M26 37v1" />
                  )}
                </svg>
                <div>
                  <small>
                    0{i + 1}　{known ? 'Found' : 'Clue'}
                  </small>
                  <h3>{known ? s.name : s.region}</h3>
                  <p>{known ? s.note : s.clue}</p>
                </div>
              </li>
            );
          })}
        </ol>
        <footer>
          <span>
            {found.length === secrets.length
              ? '✧　Master explorer'
              : 'Swell　 /　 Field notes'}
          </span>
          <button type="button" onClick={toggle}>
            Back to swimming
          </button>
        </footer>
      </div>
    </dialog>
  );
}

export function DiscoveryNotice() {
  const id = useGameStore((s) => s.newSecret);
  const toggle = useGameStore((s) => s.toggleJournal);
  const found = secrets.find((s) => s.id === id);
  if (!found) return null;
  return (
    <button
      type="button"
      className="discovery"
      onClick={toggle}
      aria-live="polite"
    >
      <span>✧　Journal entry</span> {found.name}
    </button>
  );
}
