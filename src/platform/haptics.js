import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

const GAP = 55; // ms; motors blur faster pulses into one long buzz
let last = 0;
export const haptics = { enabled: true };

function run(call) {
  // Devices without a vibrator reject; the game simply stays silent there.
  call().catch((err) => {
    haptics.enabled = false;
    console.warn('Haptics unavailable', err);
  });
}

export function buzz(kind) {
  if (!haptics.enabled) return;
  const now = performance.now();
  if (kind === 'light' && now - last < GAP) return;
  last = now;
  if (kind === 'success') run(() => Haptics.notification({ type: NotificationType.Success }));
  else if (kind === 'fail') run(() => Haptics.notification({ type: NotificationType.Error }));
  else run(() => Haptics.impact({ style: { light: ImpactStyle.Light, medium: ImpactStyle.Medium, heavy: ImpactStyle.Heavy }[kind] }));
}
