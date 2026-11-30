import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BLOCKED_ROOT_ENTRIES = new Set([
  'server.js',
  'server.test.js',
  'package.json',
  'package-lock.json',
  'metadata.json',
  'node_modules',
]);

export function isBlockedPath(requestPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(requestPath);
  } catch {
    return true;
  }

  const normalized = path.posix.normalize(decoded);
  const segments = normalized.split('/').filter(Boolean);

  if (segments.length === 0) {
    return false;
  }

  if (segments.some((segment) => segment.startsWith('.'))) {
    return true;
  }

  return BLOCKED_ROOT_ENTRIES.has(segments[0].toLowerCase());
}

export function createApp(rootDir = __dirname) {
  const app = express();

  app.use((req, res, next) => {
    if (isBlockedPath(req.path)) {
      return res.status(404).send('Not Found');
    }
    next();
  });

  app.use(
    express.static(rootDir, {
      dotfiles: 'ignore',
      index: 'index.html',
    }),
  );

  return app;
}

const isDirectRun =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === __filename;

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3000;
  const host = '0.0.0.0';
  const app = createApp();

  app.listen(port, host, () => {
    console.log(`JH English server listening at http://${host}:${port}`);
  });
}
