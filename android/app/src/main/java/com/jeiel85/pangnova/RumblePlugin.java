package com.jeiel85.pangnova;

import android.content.Context;
import android.os.Build;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.VibrationEffect.Composition;
import android.os.Vibrator;
import androidx.annotation.RequiresApi;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Vibration with a strength. Good motors get composed taps and thuds, plain ones a timed buzz. */
@CapacitorPlugin(name = "Rumble")
public class RumblePlugin extends Plugin {

    private Vibrator vibrator;
    private boolean rich;

    @Override
    public void load() {
        vibrator = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
        rich =
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            vibrator.areAllPrimitivesSupported(
                Composition.PRIMITIVE_TICK,
                Composition.PRIMITIVE_CLICK,
                Composition.PRIMITIVE_THUD,
                Composition.PRIMITIVE_QUICK_RISE,
                Composition.PRIMITIVE_QUICK_FALL
            );
    }

    /** kind: pop, thump, rise, win or drop. strength: 0 to 1. */
    @PluginMethod
    public void play(PluginCall call) {
        if (!vibrator.hasVibrator()) {
            call.reject("No vibrator");
            return;
        }
        String kind = call.getString("kind", "pop");
        float strength = Math.max(0.05f, Math.min(1f, call.getFloat("strength", 1f)));
        VibrationEffect effect = rich ? composed(kind, strength) : timed(kind, strength);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_MEDIA));
        } else {
            vibrator.vibrate(effect);
        }
        call.resolve();
    }

    @RequiresApi(Build.VERSION_CODES.S)
    private static VibrationEffect composed(String kind, float k) {
        Composition c = VibrationEffect.startComposition();
        switch (kind) {
            case "thump":
                c.addPrimitive(Composition.PRIMITIVE_THUD, k);
                break;
            case "rise":
                c.addPrimitive(Composition.PRIMITIVE_QUICK_RISE, k).addPrimitive(Composition.PRIMITIVE_THUD, k);
                break;
            case "win":
                c.addPrimitive(Composition.PRIMITIVE_CLICK, k * 0.7f).addPrimitive(Composition.PRIMITIVE_CLICK, k, 90);
                break;
            case "drop":
                c.addPrimitive(Composition.PRIMITIVE_QUICK_FALL, k).addPrimitive(Composition.PRIMITIVE_THUD, k * 0.6f, 60);
                break;
            default:
                c.addPrimitive(k < 0.45f ? Composition.PRIMITIVE_TICK : Composition.PRIMITIVE_CLICK, k);
        }
        return c.compose();
    }

    private VibrationEffect timed(String kind, float k) {
        // Without amplitude control the strength can only be told by the length.
        boolean graded = vibrator.hasAmplitudeControl();
        int level = graded ? Math.max(1, Math.round(255 * k)) : VibrationEffect.DEFAULT_AMPLITUDE;
        int half = graded ? Math.max(1, level / 2) : level;
        switch (kind) {
            case "thump":
                return VibrationEffect.createOneShot(graded ? 34 : Math.round(18 + 22 * k), level);
            case "rise":
                return VibrationEffect.createWaveform(new long[] { 0, 50, 20, 60 }, new int[] { 0, half, 0, level }, -1);
            case "win":
                return VibrationEffect.createWaveform(new long[] { 0, 18, 80, 30 }, new int[] { 0, half, 0, level }, -1);
            case "drop":
                return VibrationEffect.createWaveform(new long[] { 0, 60, 60, 40 }, new int[] { 0, level, 0, half }, -1);
            default:
                return VibrationEffect.createOneShot(graded ? 12 : Math.round(6 + 8 * k), level);
        }
    }
}
