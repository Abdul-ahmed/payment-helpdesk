import { createApp } from './app.ts';

const port = Number(process.env.PORT ?? 3000);

const app = createApp({
  siteKey: process.env.TENSORPASS_SITE_KEY ?? '',
  allowedHosts: (process.env.ALLOWED_HOSTS ?? 'localhost,127.0.0.1').split(',').map((host) => host.trim()),
  requestsPerMinute: 60,
});

app.listen(port, () => console.log(`http://localhost:${port}`));
