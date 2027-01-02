// Vibration. On Android the small Rumble plugin (RumblePlugin.java) plays it with a strength;
// a browser can only be told how long.
import { Capacitor, registerPlugin } from '@capacitor/core';

const Rumble = registerPlugin('Rumble');
const GAP = 48; // ms; motors blur faster pulses into one long buzz
const WEB = { pop: 8, thump: 26, rise: [40, 20, 50], win: [16, 70, 26], drop: [50, 50, 30] };
let last = 0;
let strongest = 0;
export const haptics = { enabled: true };

// A stronger pulse may cut into a weaker one, never the other way round.
export function buzz(kind, strength = 1) {
  if (!haptics.enabled) return;
  const now = performance.now();
  if (now - last < GAP && (kind === 'pop' || strength <= strongest)) return;
  last = now;
  strongest = strength;
  if (!Capacitor.isNativePlatform()) { navigator.vibrate?.(WEB[kind]); return; }
  // Devices without a vibrator reject; the game simply stays still there.
  Rumble.play({ kind, strength }).catch((err) => {
    haptics.enabled = false;
    console.warn('Vibration unavailable', err);
  });
}
