import type { CapacitorConfig } from '@capacitor/cli';

/** Phone shells around the same web app. Build the web app with VITE_API_ORIGIN and VITE_PUBLIC_ORIGIN set first. */
const config: CapacitorConfig = {
  appId: 'app.sameset.mobile',
  appName: 'Same Set',
  webDir: '../web/dist',
  backgroundColor: '#060914',
  android: { allowMixedContent: false, webContentsDebuggingEnabled: false },
};
export default config;
