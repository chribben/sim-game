import { useEffect, useRef, type PointerEvent } from 'react';
import { steer, touch } from '../game/input/touch';
import { useGameStore } from '../state/gameStore';

function useHold(
  update: (event: PointerEvent<HTMLButtonElement> | null) => void,
) {
  const owner = useRef<number | null>(null);
  const latest = useRef(update);
  latest.current = update;
  useEffect(() => {
    const clear = () => {
      owner.current = null;
      latest.current(null);
    };
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    return () => {
      clear();
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
    };
  }, []);
  const end = (event: PointerEvent<HTMLButtonElement>) => {
    if (owner.current !== event.pointerId) return;
    owner.current = null;
    update(null);
  };
  return {
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      if (owner.current !== null || event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      owner.current = event.pointerId;
      update(event);
    },
    onPointerMove(event: PointerEvent<HTMLButtonElement>) {
      if (owner.current === event.pointerId) update(event);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
  };
}

function Stick() {
  const knob = useRef<HTMLSpanElement>(null);
  const hold = useHold((event) => {
    if (event) {
      const box = event.currentTarget.getBoundingClientRect();
      steer(
        event.clientX - box.x - box.width / 2,
        event.clientY - box.y - box.height / 2,
        box.width * 0.33,
      );
    } else steer(0, 0, 1);
    if (knob.current)
      knob.current.style.transform = `translate(${touch.x * 80}%, ${-touch.forward * 80}%)`;
  });
  return (
    <button aria-label="Move" className="stick" {...hold}>
      <span ref={knob} />
    </button>
  );
}

function Action({
  action,
  label,
}: {
  action: 'dive' | 'rise' | 'sprint';
  label: string;
}) {
  const hold = useHold((event) => {
    touch[action] = !!event;
  });
  return <button {...hold}>{label}</button>;
}

export function TouchControls() {
  const camera = useGameStore((s) => s.camera);
  const ready = useGameStore((s) => s.ledge) && camera !== 'Free';
  const next = useGameStore((s) => s.nextSubject);
  return (
    <div className="touch-controls" onContextMenu={(e) => e.preventDefault()}>
      {camera === 'Wildlife' ? (
        <button onClick={next}>Next animal →</button>
      ) : (
        <>
          <Stick />
          <div className="swim-actions">
            <Action action="sprint" label="Sprint" />
            <Action action="rise" label={ready ? 'Jump' : 'Rise'} />
            {!ready && (
              <Action
                action="dive"
                label={camera === 'Free' ? 'Down' : 'Dive'}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
