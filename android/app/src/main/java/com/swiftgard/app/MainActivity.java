package com.swiftgard.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // The app's own plugin for use mode (screen on, lock screen, vibration).
        registerPlugin(SwiftgardDevicePlugin.class);
        // BridgeActivity sets the theme without an action bar and the content
        // view first. Calling EdgeToEdge earlier builds the window with the
        // splash theme's action bar, which then covers the top of the page.
        super.onCreate(savedInstanceState);
        // Draw under the status and navigation bars on every Android version,
        // as Android 15 and later do anyway for apps that target API 35 or
        // higher. The page keeps its content clear of the bars (src/index.css).
        EdgeToEdge.enable(this);
    }
}
