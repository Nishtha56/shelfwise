import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { apiRouter } from './routes/index.js';

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');

export function createApp() {
  const app = express();
  // Behind a hosting proxy, this lets the rate limiter see the real visitor address.
  if (env.NODE_ENV === 'production') app.set('trust proxy', 1);

  app.use(helmet());
  // Pictures and product files need more room than any other request.
  app.use(['/api/profile/picture', '/api/products/bulk'], express.json({ limit: '300kb' }));
  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());

  app.use('/api', apiRouter(), notFound);

  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('/{*splat}', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
