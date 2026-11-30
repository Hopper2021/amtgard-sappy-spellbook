import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.swiftgard.app',
  appName: 'Swiftgard',
  webDir: 'build',
  plugins: {
    SystemBars: {
      // With WebView 140 or newer the page draws under the bars and
      // env(safe-area-inset-*) gives their size (src/index.css). An older
      // WebView cannot report it, so there Capacitor keeps the page between
      // the bars instead.
      insetsHandling: 'native',
      // public/index.html sets viewport-fit=cover in the app. Saying so here
      // stops the page jumping when Capacitor reads the tag.
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
