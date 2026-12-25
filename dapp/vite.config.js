import { defineConfig } from 'vite';

export default defineConfig({
  // Relative URLs so the build works under https://airalab.github.io/kusama-balance-snapshot/
  base: './',
  // lib.js, h160.js and xrt_merkle_proofs.json live in the repo root
  server: { fs: { allow: ['..'] } },
});
