# PaidSheet R8/ProGuard rules for the release build.
# Capacitor drives native plugins by reflection from the WebView, so the plugin
# classes and their @PluginMethod/@JavascriptInterface entry points must survive
# shrinking/obfuscation. Capacitor's own AAR ships consumer rules, but we keep
# these explicitly so a misconfigured build can't strip the bridge.

# Capacitor core + bridge
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.PluginMethod public <methods>;
}

# Official + community Capacitor plugins (push notifications, etc.)
-keep class com.capacitorjs.** { *; }

# Cordova plugins bridged through Capacitor
-keep class org.apache.cordova.** { *; }

# Anything exposed to the WebView via @JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Firebase Cloud Messaging (push)
-keep class com.google.firebase.** { *; }
-dontwarn com.google.firebase.**

# Keep source line numbers for readable crash reports, but hide the original
# file name.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
