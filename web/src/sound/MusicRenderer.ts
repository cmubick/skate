//
//  MusicRenderer.ts
//
//  Renders songs off the main thread, in a Web Worker, so the game doesn't
//  stutter while a song is made (the Kotlin uses a background thread for the
//  same reason). Music.ts starts it with
//  `new Worker(new URL('./MusicRenderer.ts', import.meta.url), { type: 'module' })`,
//  which Vite bundles as a worker.
//
//  Asked for a song by name, it posts back the intro as soon as it's ready, then
//  the loop. The samples are transferred, not copied.
//

import { Chiptune } from './Chiptune';
import { Songs } from './Songs';

/** What Music sends: the name of a song in `Songs.all`. */
export interface RenderRequest {
  name: string;
}

/** What comes back: each part of the song, or that the song isn't known here. */
export type RenderReply =
  | { kind: 'intro'; name: string; samples: Float32Array }
  | { kind: 'loop'; name: string; samples: Float32Array }
  | { kind: 'unknown'; name: string };

// Only when running as a worker (not when imported for its types).
const scope = globalThis as unknown as {
  WorkerGlobalScope?: unknown;
  addEventListener?: (type: 'message', listener: (event: MessageEvent<RenderRequest>) => void) => void;
  postMessage?: (message: RenderReply, transfer: Transferable[]) => void;
};

if (scope.WorkerGlobalScope !== undefined && scope.addEventListener && scope.postMessage) {
  const post = scope.postMessage.bind(globalThis);
  scope.addEventListener('message', (event) => {
    const { name } = event.data;
    const song = Songs.all.find((it) => it.name === name);
    if (!song) {
      post({ kind: 'unknown', name }, []);
      return;
    }
    const intro = Chiptune.renderIntro(song);
    post({ kind: 'intro', name, samples: intro }, [intro.buffer]);
    const loop = Chiptune.renderLoop(song);
    post({ kind: 'loop', name, samples: loop }, [loop.buffer]);
  });
}
