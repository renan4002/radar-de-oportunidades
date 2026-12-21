import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  output: 'server',
  session: false,
  adapter: cloudflare({
    imageService: 'passthrough',
  }),
  site: process.env.PUBLIC_SITE_URL || 'http://localhost:4321',
  security: {
    // Validação de origem/CSRF feita explicitamente no middleware para suportar
    // Cloudflare Workers e testes locais com consistência.
    checkOrigin: false,
  },
  server: {
    host: true,
    port: 4321,
  },
});
