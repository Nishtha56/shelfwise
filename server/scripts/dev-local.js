// Runs the app against a database on this computer, for development without Atlas.
// Data is kept in server/.localdb. server/.env is not changed.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const serverDir = fileURLToPath(new URL('..', import.meta.url));
const rootDir = fileURLToPath(new URL('../..', import.meta.url));
const dbPath = fileURLToPath(new URL('../.localdb', import.meta.url));
mkdirSync(dbPath, { recursive: true });

// A fixed port, because the replica set remembers its address between runs.
const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1, name: 'rs0', storageEngine: 'wiredTiger' },
  instanceOpts: [{ port: 27099, dbPath }],
});
const env = { ...process.env, MONGODB_URI: replSet.getUri('shelfwise') };

// Seed only the first time, so later runs keep your changes.
await mongoose.connect(env.MONGODB_URI);
const hasUsers = await mongoose.connection.collection('users').countDocuments();
await mongoose.disconnect();
if (!hasUsers) spawnSync('node', ['src/seed.js'], { cwd: serverDir, env, stdio: 'inherit' });

spawn('npm run dev', { cwd: rootDir, env, shell: true, stdio: 'inherit' }).on('exit', async (code) => {
  await replSet.stop({ doCleanup: false });
  process.exit(code ?? 0);
});
