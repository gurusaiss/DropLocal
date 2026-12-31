import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Placeholder package ID — confirm final identity with client before Play Store release
  appId: 'com.droplocal.parcel',
  appName: 'DropLocal',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
