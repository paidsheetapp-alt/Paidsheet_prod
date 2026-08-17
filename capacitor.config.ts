import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.paidsheet.app',
  appName: 'PaidSheet',
  webDir: 'dist',
  plugins: {
    PushNotifications: {
      // iOS-only setting: which parts of a push the OS presents while the app is
      // in the FOREGROUND. We intentionally omit 'alert' so iOS does not show its
      // own banner in the foreground — PushBridge.tsx surfaces an in-app toast
      // instead, matching Android (where the OS also suppresses the banner while
      // the app is open). Background/killed pushes still show the full system
      // notification on both platforms.
      presentationOptions: ['badge', 'sound'],
    },
    SplashScreen: {
      // We hide the native splash from JS the moment React is ready, so there's
      // no blank-webview gap on cold start and no fixed multi-second wait.
      launchAutoHide: false,
      backgroundColor: '#0E1018',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
  },
};

export default config;
