import { createApp } from './app.js';
import { connectDb } from './config/db.js';
import { env } from './config/env.js';

try {
  await connectDb(env.MONGODB_URI);
  createApp().listen(env.PORT, () => console.log(`API listening on port ${env.PORT}`));
} catch (err) {
  console.error('Could not start:', err.message);
  process.exit(1);
}
