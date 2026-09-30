import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.ionic.starter',
  appName: 'Gerenciador de Medicamentos',
  webDir: 'www',
  plugins: {
    SystemBars: {
      insetsHandling: 'disable'
    }
  }
};

export default config;
