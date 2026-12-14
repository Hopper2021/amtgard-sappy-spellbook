package com.swiftgard.app;

import android.app.Activity;
import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * What use mode needs from the phone (src/device.ts calls it): keep the screen
 * on, show over the lock screen so the power button brings use mode back
 * without unlocking, and a short vibration for Refresh, Respawn and New game.
 * Printing is added with print mode.
 */
@CapacitorPlugin(name = "SwiftgardDevice")
public class SwiftgardDevicePlugin extends Plugin {

    private boolean overLockScreen = false;

    /** Keeps the screen on while use mode is open. The power button still turns it off. */
    @PluginMethod
    public void keepScreenOn(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            if (on) activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    /**
     * Shows the app over the lock screen while use mode is open. The phone stays
     * locked: leaving the app shows the lock screen, and other apps need the PIN.
     */
    @PluginMethod
    public void showOverLockScreen(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            overLockScreen = on;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                activity.setShowWhenLocked(on);
            } else if (on) {
                activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
            } else {
                activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
            }
            call.resolve();
        });
    }

    /**
     * What this plugin has set, for the device tests. The window flag is read
     * from the app's own window settings, since a debugger attached to the
     * WebView (as Playwright is) keeps the screen on by itself.
     */
    @PluginMethod
    public void status(PluginCall call) {
        Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            JSObject result = new JSObject();
            int flags = activity.getWindow().getAttributes().flags;
            result.put("keepScreenOn", (flags & WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) != 0);
            result.put("overLockScreen", overLockScreen);
            call.resolve(result);
        });
    }

    /** One short buzz. */
    @PluginMethod
    public void vibrate(PluginCall call) {
        int ms = Math.max(1, Math.min(500, call.getInt("ms", 40)));
        Vibrator vibrator;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager manager = (VibratorManager) getContext().getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            vibrator = manager != null ? manager.getDefaultVibrator() : null;
        } else {
            vibrator = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
        }
        if (vibrator != null && vibrator.hasVibrator()) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                vibrator.vibrate(ms);
            }
        }
        call.resolve();
    }
}
