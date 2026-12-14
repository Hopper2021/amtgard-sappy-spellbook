package com.swiftgard.app;

import android.app.Activity;
import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.WindowManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * What use mode needs from the phone (src/device.ts calls it): keep the screen
 * on, show over the lock screen so the power button brings use mode back
 * without unlocking, and a short vibration for Refresh, Respawn and New game.
 * It also prints print mode's cards, since Android WebView has no
 * window.print().
 */
@CapacitorPlugin(name = "SwiftgardDevice")
public class SwiftgardDevicePlugin extends Plugin {

    private boolean overLockScreen = false;

    // The WebView being printed. Android's guide says to keep a reference to it
    // until the print job is made, or it can be garbage collected first.
    private WebView printView;

    /**
     * Opens Android's print dialog for a finished card (src/print.ts makes the
     * HTML, with its text size already chosen). WebView printing ignores the
     * page's @page size, so the paper is chosen here: letter, a4, or a card
     * size for printing straight on the card.
     */
    @PluginMethod
    public void print(PluginCall call) {
        String html = call.getString("html");
        String name = call.getString("name", "Swiftgard");
        String media = call.getString("media", "letter");
        if (html == null) {
            call.reject("No document to print");
            return;
        }
        Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            WebView view = new WebView(activity);
            view.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView loaded, String url) {
                    PrintManager printManager = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                    PrintDocumentAdapter adapter = loaded.createPrintDocumentAdapter(name);
                    PrintAttributes attributes = new PrintAttributes.Builder()
                        .setMediaSize(mediaSize(media))
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                        .build();
                    printManager.print(name, adapter, attributes);
                    printView = null;
                    call.resolve();
                }
            });
            view.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
            printView = view;
        });
    }

    private static PrintAttributes.MediaSize mediaSize(String media) {
        switch (media) {
            case "a4":
                return PrintAttributes.MediaSize.ISO_A4;
            case "3x5":
                return PrintAttributes.MediaSize.NA_INDEX_3X5.asLandscape();
            case "4x6":
                return PrintAttributes.MediaSize.NA_INDEX_4X6.asLandscape();
            case "wallet":
                // 3.5 x 2 in, a business card. Sizes are in thousandths of an inch.
                return new PrintAttributes.MediaSize("SWIFTGARD_WALLET", "Wallet card 3.5 x 2 in", 3500, 2000);
            default:
                return PrintAttributes.MediaSize.NA_LETTER;
        }
    }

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
