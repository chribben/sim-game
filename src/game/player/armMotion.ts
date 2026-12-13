import { type AnimationAction, type Group, Quaternion } from 'three';

// A crawl turns the shoulder through a full revolution. Blending that rotation
// against the resting arm flips the shortest arc halfway through the stroke.
// Follow one continuous clip at a time and ease from the last displayed pose.
export function createArmMotion(
  scene: Group,
  clips: (AnimationAction | null)[],
) {
  const actions = clips.filter(
    (clip): clip is AnimationAction => clip !== null,
  );
  const arms = ['UpperArmL', 'UpperArmR', 'ForearmL', 'ForearmR'].flatMap(
    (name) => {
      const bone = scene.getObjectByName(name);
      if (!bone) return [];
      const tracks = actions.map((action) =>
        action
          .getClip()
          .tracks.find((track) => track.name === name + '.quaternion')
          ?.InterpolantFactoryMethodLinear(),
      );
      return [{ bone, tracks, rotation: new Quaternion() }];
    },
  );
  let started = false;
  return (delta: number, useGait: boolean) => {
    let selected = 0;
    for (let i = 1; i < actions.length; i++) {
      if (
        actions[i].getEffectiveWeight() > actions[selected].getEffectiveWeight()
      )
        selected = i;
    }
    const follow = 1 - Math.exp(-26 * delta);
    for (const { bone, tracks, rotation } of arms) {
      const target = bone.quaternion;
      const track = tracks[selected];
      if (!useGait && track)
        target.fromArray(track.evaluate(actions[selected].time)).normalize();
      if (!started) rotation.copy(target);
      else {
        const angle = rotation.angleTo(target);
        // Cap angular speed when a new stroke starts opposite the current arm.
        rotation.slerp(
          target,
          Math.min(follow, (11 * delta) / Math.max(angle, 1e-6)),
        );
      }
      target.copy(rotation);
    }
    started = true;
  };
}
