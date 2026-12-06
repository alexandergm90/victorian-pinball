import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export type Sfx =
  | 'clack'
  | 'wood'
  | 'peg'
  | 'bumper'
  | 'spring'
  | 'bell'
  | 'flipper'
  | 'steam'
  | 'split'
  | 'drain'
  | 'release'
  | 'combo'
  | 'tick'
  | 'switch'
  | 'win'
  | 'lose';

const SOURCES: Record<Sfx, number> = {
  clack: require('../../assets/sounds/clack.wav'),
  wood: require('../../assets/sounds/wood.wav'),
  peg: require('../../assets/sounds/peg.wav'),
  bumper: require('../../assets/sounds/bumper.wav'),
  spring: require('../../assets/sounds/spring.wav'),
  bell: require('../../assets/sounds/bell.wav'),
  flipper: require('../../assets/sounds/flipper.wav'),
  steam: require('../../assets/sounds/steam.wav'),
  split: require('../../assets/sounds/split.wav'),
  drain: require('../../assets/sounds/drain.wav'),
  release: require('../../assets/sounds/release.wav'),
  combo: require('../../assets/sounds/combo.wav'),
  tick: require('../../assets/sounds/tick.wav'),
  switch: require('../../assets/sounds/switch.wav'),
  win: require('../../assets/sounds/win.wav'),
  lose: require('../../assets/sounds/lose.wav'),
};

/** Voices per effect: frequent short sounds get a small round-robin pool. */
const POOL: Partial<Record<Sfx, number>> = { clack: 4, peg: 4, wood: 3, bumper: 3, tick: 2, flipper: 2, bell: 2, steam: 2 };
/** Minimum gap between triggers of the same effect (seconds). */
const MIN_GAP: Partial<Record<Sfx, number>> = { clack: 0.035, peg: 0.03, wood: 0.04, tick: 0.045, steam: 0.15, bell: 0.08 };

class AudioBank {
  private players = new Map<Sfx, AudioPlayer[]>();
  private cursor = new Map<Sfx, number>();
  private last = new Map<Sfx, number>();
  private ready = false;
  enabled = true;
  hapticsEnabled = true;
  private lastHaptic = 0;

  init() {
    if (this.ready) return;
    this.ready = true;
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    (Object.keys(SOURCES) as Sfx[]).forEach((k) => {
      const n = POOL[k] ?? 1;
      const list: AudioPlayer[] = [];
      for (let i = 0; i < n; i++) {
        try {
          list.push(createAudioPlayer(SOURCES[k]));
        } catch {
          // audio unavailable (e.g. headless); stay silent
        }
      }
      this.players.set(k, list);
    });
  }

  play(id: Sfx, volume = 1) {
    if (!this.enabled || !this.ready) return;
    const now = performance.now() / 1000;
    const gap = MIN_GAP[id] ?? 0.02;
    if (now - (this.last.get(id) ?? 0) < gap) return;
    this.last.set(id, now);
    const list = this.players.get(id);
    if (!list || !list.length) return;
    const i = (this.cursor.get(id) ?? 0) % list.length;
    this.cursor.set(id, i + 1);
    const p = list[i];
    try {
      p.volume = Math.max(0.05, Math.min(1, volume));
      p.seekTo(0).catch(() => {});
      p.play();
    } catch {
      // ignore playback errors
    }
  }

  haptic(strength: 'light' | 'medium' | 'heavy' | 'success' | 'error') {
    if (!this.hapticsEnabled || Platform.OS === 'web') return;
    const now = performance.now();
    if (now - this.lastHaptic < 60) return;
    this.lastHaptic = now;
    if (strength === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    else if (strength === 'error') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    else
      Haptics.impactAsync(
        strength === 'light' ? Haptics.ImpactFeedbackStyle.Light : strength === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Heavy,
      ).catch(() => {});
  }
}

export const audio = new AudioBank();
