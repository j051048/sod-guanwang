import type { APIRoute } from 'astro';
import { startNotifications } from '../lib/server/notify';
export const prerender = false;
export const GET: APIRoute = () => {
  // Resume pending mail on the first Coolify health check after a restart.
  startNotifications();
  return new Response('OK', {
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' }
  });
};
