import { useGameStore } from '../state/gameStore';
import type { PipAction } from '../game/environment/pip';

export function PipControls() {
  const mode = useGameStore((s) => s.pipMode);
  const available = useGameStore((s) => s.pipAvailable);
  const memory = useGameStore((s) => s.pipMemory);
  const play = useGameStore((s) => s.play);
  const trust = useGameStore((s) => s.pipTrust);
  const race = useGameStore((s) => s.pipRace);
  const cue = useGameStore((s) => s.pipCue);
  const away = mode === 'away';
  if (away && !available) return null;
  const games = mode === 'friend' || mode === 'result';
  const action = (id: PipAction, key: string, label: string) => (
    <button
      type="button"
      aria-label={label}
      onClick={(e) => {
        e.currentTarget.blur();
        play(id);
      }}
    >
      <kbd>{key}</kbd>
      {label}
    </button>
  );
  return (
    <div className="pip" role="group" aria-label="Dolphin friendship">
      <span className="pip-name">
        <svg
          width="29"
          height="23"
          viewBox="0 0 36 28"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3 19C5 13 9 10 14 8l-1-5q5 1 7 4 8-1 11 5l4 2-1 2-9-1q-4 0-6 4l-3 1 1-5q-7-1-11 5l1 5-4-3-3 1 3-4Z"
            fill="currentColor"
          />
          <circle cx="27" cy="12" r="1.1" fill="#073b46" />
        </svg>
        {!away && !race && <strong>Pip</strong>}
        {!away && !race && (
          <span
            className="pip-bond"
            aria-label={memory.friend ? 'Friends' : `Trust ${trust} of 3`}
          >
            {[0, 1, 2].map((n) => (
              <span key={n} className={n < trust ? 'earned' : ''}>
                ♥
              </span>
            ))}
          </span>
        )}
      </span>
      {race && <span className="pip-lead">{cue}</span>}
      {games && !race && (
        <>
          {action('tag', 'L', 'Tag')}
          {action('race', 'O', 'Race')}
        </>
      )}
      {race && games && action('race', 'O', 'Rematch')}
      {action(
        'whistle',
        'K',
        away
          ? memory.friend
            ? 'Call Pip'
            : 'Whistle'
          : race || mode === 'chase' || mode === 'escape'
            ? 'End'
            : 'Bye',
      )}
      {games && !race && memory.tags + memory.races > 0 && (
        <span className="pip-wins">
          Wins　 Tag {memory.tags}　 Race {memory.races}
        </span>
      )}
    </div>
  );
}
