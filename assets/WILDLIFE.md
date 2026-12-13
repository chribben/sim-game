# Wildlife assets

Swell includes six models adapted from Mint's free library. Each source mesh and its textures were released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The game loads the modified GLBs from its own public directory.

| Original | Adaptation |
|---|---|
| [Humpback whale](https://mint.gg/free-3d-models/humpback-whale) | Straightened pose, weighted spine, flukes and pectoral fins. Shared by adult and calf. |
| [Bottlenose dolphin](https://mint.gg/free-3d-models/bottlenose-dolphin) | Straightened pose and weighted swimming rig. |
| [Green sea turtle](https://mint.gg/free-3d-models/green-sea-turtle) | Weighted neck, foreflippers and hind flippers. |
| [Mahi-mahi](https://mint.gg/free-3d-models/mahi-mahi-fish) | Slimmer proportions, two mesh resolutions and smaller texture maps. |
| [Yellowfin tuna](https://mint.gg/free-3d-models/yellowfin-tuna) | Two mesh resolutions and smaller texture maps. |
| [Sardine](https://mint.gg/free-3d-models/sardine-fish) | Two mesh resolutions and smaller texture maps. |

## Regeneration

The ready-to-use models are checked into `public/models`. To edit the rigs, download the original GLBs listed above into a separate directory, preserving the filenames. Run the following in the project root using Blender 5.2.

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
  --python-exit-code 1 --python scripts/rig_wildlife.py -- /path/to/cc0/glbs
```

The generator checks the original file hashes before applying weights, normalizes each body to unit length along positive X and exports its mesh, textures and rig. The game drives the bones at runtime in `Encounters.tsx` to synchronize them with wave height, travel, roll and water contact.

The gulls, butterflyfish, jellyfish and manta rays use original geometry in `src/game/environment`. The 2,400 sardines above the canyon share an instanced mesh in `BaitBall.tsx`. The more detailed sardines on nearby passes use the adapted model listed above.

## Audio

`public/audio/humpback.mp3` is adapted from [Humpbackwhale2.ogg by Spyrogumas](https://commons.wikimedia.org/wiki/File:Humpbackwhale2.ogg), released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The local copy uses a 32 Hz high-pass filter and short fades at both ends of the loop. It is encoded as a mono 32 kHz MP3 at 80 kbps.

`src/game/effects/Soundscape.tsx` pans the song as the whale moves and synthesizes the wind, water, breathing, swim strokes, bubbles, dolphin calls and impact sounds with Web Audio.
