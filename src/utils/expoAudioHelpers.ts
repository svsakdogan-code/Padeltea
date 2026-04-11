import { createAudioPlayer, setAudioModeAsync, type AudioStatus } from 'expo-audio';

export type ManagedAudioPlayer = ReturnType<typeof createAudioPlayer>;

/** Match former `expo-av` “duck others” + speaker routing for gameplay / SFX. */
export async function setMatchPlaybackAudioMode(options: {
  playsInSilentMode: boolean;
  shouldPlayInBackground: boolean;
  duckOthers: boolean;
}): Promise<void> {
  await setAudioModeAsync({
    playsInSilentMode: options.playsInSilentMode,
    shouldPlayInBackground: options.shouldPlayInBackground,
    interruptionMode: options.duckOthers ? 'duckOthers' : 'mixWithOthers',
    shouldRouteThroughEarpiece: false,
    allowsRecording: false,
  });
}

export function disposeAudioPlayer(player: ManagedAudioPlayer | null | undefined): void {
  if (!player) return;
  try {
    player.pause();
  } catch {
    /* ignore */
  }
  try {
    player.remove();
  } catch {
    /* ignore */
  }
}

/** One-shot SFX: play once then `remove()`. */
export function playSoundEffect(
  source: number,
  onLoadedError?: (e: unknown) => void
): void {
  try {
    const player = createAudioPlayer(source, { keepAudioSessionActive: true });
    const sub = player.addListener('playbackStatusUpdate', (status: AudioStatus) => {
      if (status.didJustFinish) {
        sub.remove();
        disposeAudioPlayer(player);
      }
    });
    player.play();
  } catch (e) {
    onLoadedError?.(e);
  }
}

export type { AudioStatus };
