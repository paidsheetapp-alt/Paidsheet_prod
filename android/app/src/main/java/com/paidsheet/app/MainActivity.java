package com.paidsheet.app;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Draw the WebView edge-to-edge, BEHIND the status and navigation bars,
        // so the app's own gradient background shows through instead of the
        // default gray system-window background. The web layout pads for
        // safe-area insets (viewport-fit=cover + env(safe-area-inset-*)).
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        // Make both system bars transparent so the gradient is uninterrupted.
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);

        // Android 10+ auto-draws a translucent gray scrim behind transparent
        // system bars "for contrast" — that scrim is exactly the gray band the
        // user reported. Disable it so the bars are truly transparent.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }

        // App is a permanently-dark theme: keep bar icons light so they stay
        // visible over the dark gradient.
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }
    }
}
