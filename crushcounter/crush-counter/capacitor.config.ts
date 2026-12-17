import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.rdosio.crushcounter',
  appName: 'Crush Counter',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
}

export default config
