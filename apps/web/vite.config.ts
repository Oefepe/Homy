import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Fixed port so the address stays the same; localhost is an authorized Firebase sign-in domain.
  server: { port: 5173, strictPort: true },
});
