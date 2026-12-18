//
//  Mixer.ts
//
//  The browser's stand-in for the iOS game's AVAudioEngine (and the Android
//  port's AudioTrack mixer, android/.../sound/Mixer.kt): a few voices, each
//  playing a buffer once, or playing one and then looping another (a song's
//  intro, then the rest). Built on the Web Audio API, with one AudioContext
//  shared by every mixer.
//
//  Browsers only let a page make sound after the player has pressed a key or
//  touched the screen, so the AudioContext isn't made until then: the game calls
//  `unlockAudio()` from its key and pointer handlers (calling it every time is
//  fine; it's cheap once unlocked). Anything a mixer is asked to play before that
//  waits, and starts from the top as soon as audio is unlocked. (Sounds drops
//  one-off effects asked for before then, so they don't all go off at once.)
//
//  Each voice is a GainNode (its volume) into the mixer's own GainNode (pause)
//  into the speakers. A one-off plays on an AudioBufferSourceNode. An intro and
//  a loop are two sources: the loop is started, with `loop = true`, at the exact
//  moment on the audio clock that the intro ends, so it follows without a gap.
//

/** A voice's state, as in the Kotlin: what it's playing and what follows. */
class Voice {
  samples: Float32Array | undefined = undefined;
  next: Float32Array | undefined = undefined;
  loopNext = false;
  volume = 1;
  gain: GainNode | undefined = undefined;
  sources: AudioBufferSourceNode[] = [];
  /** False while it waits for audio to be unlocked. */
  started = false;
  /** On the audio clock: when what's playing runs out. Infinity once it loops. */
  endsAt = Infinity;
}

// The shared AudioContext

let context: AudioContext | undefined;
let primed = false;
/** True while every mixer is paused, so the whole context is suspended. */
let suspendedByPause = false;
const mixers = new Set<Mixer>();

function makeContext(): AudioContext | undefined {
  if (context) return context;
  const scope = globalThis as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Context = scope.AudioContext ?? scope.webkitAudioContext;
  if (!Context) return undefined;
  try {
    context = new Context({ latencyHint: 'interactive' });
  } catch {
    try {
      context = new Context();
    } catch {
      // A browser that can't set up sound plays without it.
      return undefined;
    }
  }
  const made = context;
  made.addEventListener('statechange', () => {
    if (made.state === 'running') startWaitingVoices();
  });
  return made;
}

function startWaitingVoices(): void {
  for (const mixer of mixers) mixer.startWaiting();
}

/**
 * Lets the game make sound. Browsers allow audio only after the player has
 * pressed a key, clicked or touched, so call this from the game's first (or
 * every) keydown / pointerdown / touchend handler, inside the event. Makes the
 * shared AudioContext the first time and resumes it if the browser suspended it.
 * Whatever the game already asked to play (music, a loop) then starts.
 */
export function unlockAudio(): void {
  const audio = makeContext();
  if (!audio || suspendedByPause) return;
  if (!primed) {
    // Older iOS Safari only unlocks once a sound has started inside the gesture.
    primed = true;
    try {
      const silent = audio.createBufferSource();
      silent.buffer = audio.createBuffer(1, 1, audio.sampleRate);
      silent.connect(audio.destination);
      silent.start(0);
    } catch {
      // Not needed anywhere else.
    }
  }
  if (audio.state !== 'running') {
    audio.resume().then(startWaitingVoices, () => {});
  }
}

/** True once audio is unlocked and playing (not suspended for a pause). */
export function isAudioRunning(): boolean {
  return context?.state === 'running';
}

function updateSuspension(): void {
  if (!context) return;
  const allPaused = mixers.size > 0 && [...mixers].every((it) => it.isPaused);
  if (allPaused && !suspendedByPause) {
    suspendedByPause = true;
    context.suspend().catch(() => {});
  } else if (!allPaused && suspendedByPause) {
    suspendedByPause = false;
    context.resume().then(startWaitingVoices, () => {});
  }
}

/** Each sample array's AudioBuffer, made the first time it plays. */
const audioBuffers = new WeakMap<Float32Array, AudioBuffer>();

export class Mixer {
  private readonly voices: Voice[];
  private output: GainNode | undefined = undefined;
  private paused = false;

  constructor(
    private readonly sampleRate: number,
    voiceCount: number,
    readonly name: string,
  ) {
    this.voices = Array.from({ length: voiceCount }, () => new Voice());
    mixers.add(this);
  }

  /** True while anything is playing. */
  get isPlaying(): boolean {
    return this.voices.some((_, index) => this.isVoicePlaying(index));
  }

  /** True between `pause()` and `resume()`. */
  get isPaused(): boolean {
    return this.paused;
  }

  /** Plays `samples` on a voice, from the start, replacing what it was playing.
   *  With `loop`, `samples` plays once and then `loop` repeats until stopped.
   *  With `loopFirst`, `samples` itself repeats. */
  play(voice: number, samples: Float32Array, volume: number, options: { loop?: Float32Array; loopFirst?: boolean } = {}): void {
    const v = this.voices[voice];
    this.silence(v);
    const loopFirst = options.loopFirst ?? false;
    v.samples = samples;
    v.next = loopFirst ? samples : options.loop;
    v.loopNext = loopFirst || options.loop !== undefined;
    v.volume = volume;
    this.start(v);
  }

  /** Sets what `voice` loops once `current` finishes, if `current` is still what it's
   *  playing (a song's intro, started before the rest was ready). False if it isn't. */
  setLoop(voice: number, current: Float32Array, loop: Float32Array): boolean {
    const v = this.voices[voice];
    this.refresh(v);
    if (v.samples !== current || v.next !== undefined) return false;
    v.next = loop;
    v.loopNext = true;
    if (v.started && context) this.startLoop(context, v, loop, v.endsAt);
    return true;
  }

  setVolume(voice: number, volume: number): void {
    const v = this.voices[voice];
    v.volume = volume;
    if (v.gain) v.gain.gain.value = volume;
  }

  isVoicePlaying(voice: number): boolean {
    const v = this.voices[voice];
    this.refresh(v);
    return v.samples !== undefined;
  }

  stop(voice: number): void {
    const v = this.voices[voice];
    this.silence(v);
    v.samples = undefined;
    v.next = undefined;
  }

  stopAll(): void {
    for (let voice = 0; voice < this.voices.length; voice++) this.stop(voice);
  }

  /** The page was hidden: go quiet. Once every mixer is paused the shared context
   *  is suspended, which holds every voice where it is. */
  pause(): void {
    this.paused = true;
    if (this.output) this.output.gain.value = 0;
    updateSuspension();
  }

  resume(): void {
    this.paused = false;
    if (this.output) this.output.gain.value = 1;
    updateSuspension();
  }

  /** Starts the voices that were waiting for audio to be unlocked. */
  startWaiting(): void {
    for (const v of this.voices) if (v.samples !== undefined && !v.started) this.start(v);
  }

  // Playing

  private start(v: Voice): void {
    const samples = v.samples;
    if (!samples || !context || context.state !== 'running') return;
    const audio = context;
    if (!this.output) {
      this.output = audio.createGain();
      this.output.gain.value = this.paused ? 0 : 1;
      this.output.connect(audio.destination);
    }
    if (!v.gain) {
      v.gain = audio.createGain();
      v.gain.connect(this.output);
    }
    v.gain.gain.value = v.volume;
    v.started = true;
    const now = audio.currentTime;
    if (v.loopNext && v.next === samples) {
      // A loop from the start.
      v.endsAt = now;
      this.startLoop(audio, v, samples, now);
      return;
    }
    const end = now + samples.length / this.sampleRate;
    v.endsAt = end;
    if (samples.length > 0) this.source(audio, v, samples).start(now);
    if (v.loopNext && v.next) this.startLoop(audio, v, v.next, end);
  }

  private startLoop(audio: AudioContext, v: Voice, loop: Float32Array, at: number): void {
    v.endsAt = Infinity;
    if (loop.length === 0) return;
    const source = this.source(audio, v, loop);
    source.loop = true;
    source.start(Math.max(at, audio.currentTime));
  }

  private source(audio: AudioContext, v: Voice, samples: Float32Array): AudioBufferSourceNode {
    const source = audio.createBufferSource();
    source.buffer = this.buffer(audio, samples);
    source.connect(v.gain!);
    v.sources.push(source);
    source.onended = () => {
      source.disconnect();
      const index = v.sources.indexOf(source);
      if (index >= 0) v.sources.splice(index, 1);
    };
    return source;
  }

  private buffer(audio: AudioContext, samples: Float32Array): AudioBuffer {
    let buffer = audioBuffers.get(samples);
    if (!buffer) {
      buffer = audio.createBuffer(1, samples.length, this.sampleRate);
      buffer.getChannelData(0).set(samples);
      audioBuffers.set(samples, buffer);
    }
    return buffer;
  }

  /** Stops a voice's sources, leaving what it should play. */
  private silence(v: Voice): void {
    for (const source of v.sources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // Already stopped.
      }
      source.disconnect();
    }
    v.sources = [];
    v.started = false;
    v.endsAt = Infinity;
  }

  /** A one-off that has run out is done: the voice is free again. */
  private refresh(v: Voice): void {
    if (v.samples !== undefined && v.started && context && context.currentTime >= v.endsAt) {
      this.silence(v);
      v.samples = undefined;
      v.next = undefined;
    }
  }
}
