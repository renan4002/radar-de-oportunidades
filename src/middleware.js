import { defineMiddleware } from 'astro:middleware';
import { getRuntimeEnv } from './lib/env.js';
import { buildCspHeader, isSameOriginRequest } from './lib/security.js';
import { jsonResponse } from './lib/auth.js';

function applySecurityHeaders(response, env, pathname) {
  const headers = new Headers(response.headers);

  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), geolocation=(), microphone=(), payment=()');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

  if (!headers.has('Content-Security-Policy') && !pathname.startsWith('/go/')) {
    headers.set('Content-Security-Policy', buildCspHeader(env.PUBLIC_SUPABASE_URL));
  }

  if (pathname.startsWith('/admin') || pathname.startsWith('/api/')) {
    headers.set('Cache-Control', 'no-store');
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export const onRequest = defineMiddleware(async (context, next) => {
  const env = await getRuntimeEnv();
  const url = new URL(context.request.url);
  const pathname = url.pathname;

  // Proteção CSRF para rotas mutáveis de API (POST, PUT, PATCH, DELETE)
  if (
    pathname.startsWith('/api/') &&
    !isSameOriginRequest(context.request, url.origin)
  ) {
    return applySecurityHeaders(
      jsonResponse({ error: 'Origem da requisição não autorizada (CSRF).' }, 403),
      env,
      pathname
    );
  }

  const response = await next();
  return applySecurityHeaders(response, env, pathname);
});
