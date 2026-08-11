import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.paidsheet.app',
  appName: 'PaidSheet',
  webDir: 'dist',
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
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
