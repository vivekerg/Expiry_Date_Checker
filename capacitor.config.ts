import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.expirydatechecker.app',
  appName: 'Expiry Date Checker',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: true, // allows local dev APIs (e.g. http://10.0.2.2:3001) during debug builds
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_expiry',
      iconColor: '#157A4F',
    },
  },
};

export default config;
