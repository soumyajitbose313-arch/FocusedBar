import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function isLegacyServerKey(key: string) {
  const payload = key.split('.')[1];
  if (!payload) return false;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role === 'service_role';
  } catch {
    return false;
  }
}

export default defineConfig(({ mode }) => {
  const key = loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (key && (key.startsWith('sb_secret_') || isLegacyServerKey(key))) {
    throw new Error('Use a Supabase publishable key in VITE_SUPABASE_PUBLISHABLE_KEY.');
  }

  return {
    plugins: [react(), tailwindcss()],
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [{ name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ }],
          },
        },
      },
    },
  };
});
