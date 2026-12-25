import { createApp } from './app.ts';

const port = Number(process.env.PORT ?? 3000);

const app = createApp({
  siteKey: process.env.TENSORPASS_SITE_KEY ?? '',
  allowedHosts: (process.env.ALLOWED_HOSTS ?? 'localhost,127.0.0.1').split(',').map((host) => host.trim()),
  requestsPerMinute: 60,
});

// Only this machine can connect directly. In production, Caddy passes visitors on.
app.listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
