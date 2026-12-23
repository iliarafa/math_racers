import type { CapacitorConfig } from '@capacitor/core';

const config: CapacitorConfig = {
  appId: 'live.mathracer.app',
  appName: 'Math Racer',
  version: '2.0.0',
  webDir: 'dist/public',
  ios: {
    contentInset: 'never',
    // The free app only needs rotation. Keep the dormant purchase SDK out of iOS archives.
    includePlugins: ['@capacitor/screen-orientation']
  }
};

export default config;
