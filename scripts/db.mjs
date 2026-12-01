#!/usr/bin/env node
/**
 * Embedded PostgreSQL 16 lifecycle manager for local development.
 * Production uses Docker Compose / managed PostgreSQL instead.
 *
 *   npm run db:up      start on :5433 (keep terminal open)
 *   npm run db:down    stop the local instance
 *   npm run db:reset   stop and delete the local data directory
 */
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataRoot = resolve(root, '.pgdata');
const dataDir = resolve(dataRoot, 'data');
const marker = resolve(dataRoot, '.initialised');
const pidFile = resolve(dataRoot, '.server.pid');

const port = Number(process.env.EMBEDDED_PG_PORT || 5433);
const user = 'medcore';
const password = 'medcore';
const database = 'medcore';
const command = process.argv[2] || 'up';

function readPid() {
  if (!existsSync(pidFile)) return null;
  const pid = Number(readFileSync(pidFile, 'utf8').trim());
  return Number.isFinite(pid) && pid > 0 ? pid : null;
}

async function stop() {
  const pid = readPid();
  if (!pid) {
    console.log('No embedded PostgreSQL instance recorded. Nothing to stop.');
    return;
  }
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' });
    } else {
      process.kill(pid, 'SIGTERM');
    }
    console.log(`Stopped embedded PostgreSQL (pid ${pid}).`);
  } catch {
    console.log('Process already stopped.');
  }
  try { rmSync(pidFile, { force: true }); } catch {}
}

if (command === 'down') {
  await stop();
  process.exit(0);
}

if (command === 'reset') {
  await stop();
  rmSync(dataRoot, { recursive: true, force: true });
  console.log('Local database data directory removed.');
  process.exit(0);
}

// up
mkdirSync(dataRoot, { recursive: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user,
  password,
  port,
  persistent: true,
  onLog: () => {},
});

try {
  if (!existsSync(marker)) {
    console.log('Initialising embedded PostgreSQL 16 cluster...');
    await pg.initialise();
    writeFileSync(marker, new Date().toISOString());
  }
  await pg.start();
  try {
    await pg.createDatabase(database);
    console.log(`Database "${database}" created.`);
  } catch {
    console.log(`Database "${database}" already exists.`);
  }
  writeFileSync(pidFile, String(process.pid));

  console.log('\n  Embedded PostgreSQL 16 is running');
  console.log(`  Host: localhost  Port: ${port}  User: ${user}  Database: ${database}`);
  console.log('  Press Ctrl+C to stop.\n');

  const shutdown = async () => {
    console.log('\nShutting down embedded PostgreSQL...');
    try { await pg.stop(); } catch {}
    try { rmSync(pidFile, { force: true }); } catch {}
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
} catch (error) {
  console.error('Embedded PostgreSQL failed to start:', error?.message || error);
  console.error('If the data directory is corrupted, run: npm run db:reset');
  process.exit(1);
}
