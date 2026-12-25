import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, copyFileSync, readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { refreshSessions } from './refresh-sessions.mjs';
import { dependenciesReady } from './dependencies.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const windows = process.platform === 'win32';
const compose = ['compose'];
const command = process.argv[2];

function launch(program, args, options = {}) {
  // npm.cmd needs cmd.exe on Windows; all arguments here are fixed by this script.
  return windows && program === 'npm'
    ? spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', ['npm.cmd', ...args].join(' ')], options)
    : spawn(program, args, options);
}

async function run(program, args, cwd = root, env = process.env) {
  console.log(`> ${program} ${args.join(' ')}`);
  await new Promise((resolve, reject) => {
    const child = launch(program, args, { cwd, env, stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', (code) => code === 0 ? resolve() : reject(new Error(`${program} failed (${code}).`)));
  });
}

function environment() {
  const require = createRequire(path.join(root, 'backend/package.json'));
  if (!existsSync(path.join(root, 'backend/.env'))) {
    throw new Error('backend/.env is missing. Run npm run setup first.');
  }
  const config = require('dotenv').parse(readFileSync(path.join(root, 'backend/.env')));
  return { require, config: { ...config, ...process.env } };
}

async function database(prepare = false, refresh = false) {
  const { require, config } = environment();
  if (!['127.0.0.1', 'localhost'].includes(config.DB_HOST || '127.0.0.1') ||
      Number(config.DB_PORT || 3308) !== 3308 || (config.DB_NAME || 'kino') !== 'kino') {
    throw new Error('These commands manage the local Compose database (localhost:3308/kino). Remote/custom databases require separate setup.');
  }
  await run('docker', [...compose, 'up', '-d', '--wait']);
  const mysql = require('mysql2/promise');
  let connection;
  console.log('Waiting for MariaDB (up to 60 seconds)...');
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      connection = await mysql.createConnection({
        host: config.DB_HOST || '127.0.0.1', port: Number(config.DB_PORT || 3308),
        user: config.DB_USER, password: config.DB_PASSWORD, database: config.DB_NAME || 'kino',
        connectTimeout: 2000, multipleStatements: true,
      });
      break;
    } catch (error) {
      if (!['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'PROTOCOL_CONNECTION_LOST'].includes(error.code)) {
        throw new Error(`MariaDB connection failed (${error.code}). Check backend/.env and the existing database password.`);
      }
      if (attempt === 29) throw new Error('MariaDB did not become ready. Check Docker Desktop and npm run db:status.');
      await delay(2000);
    }
  }
  try {
    if (prepare) {
      const [tables] = await connection.query(
        "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('movies', 'halls', 'sessions', 'users', 'reviews', '_prisma_migrations')",
      );
      const existing = new Set(tables.map(table => table.name));
      if (existing.size === 0 || existing.has('_prisma_migrations')) {
        const user = encodeURIComponent(config.DB_USER || 'kino_user');
        const password = encodeURIComponent(config.DB_PASSWORD || '');
        const host = config.DB_HOST || '127.0.0.1';
        await run('npm', ['run', 'prisma:deploy'], path.join(root, 'backend'), {
          ...process.env, DATABASE_URL: `mysql://${user}:${password}@${host}:3308/kino`,
        });
        const halls = readFileSync(path.join(root, 'database/halls.sql'), 'utf8');
        await connection.query(halls.slice(halls.indexOf('INSERT INTO halls')));
      } else {
        await prepareLegacyDatabase(connection);
        const [giftColumns] = await connection.query("SHOW COLUMNS FROM booking_orders LIKE 'gift_card_id'");
        if (!giftColumns.length) {
          await connection.query(readFileSync(path.join(root, 'backend/prisma/migrations/9zzzzzzzzzzzzzzzzzz_gift_cards/migration.sql'), 'utf8'));
        }
        const [refundColumns] = await connection.query("SHOW COLUMNS FROM gift_cards LIKE 'refunded_at'");
        if (!refundColumns.length) {
          await connection.query(readFileSync(path.join(root, 'backend/prisma/migrations/9zzzzzzzzzzzzzzzzzzz_gift_card_refunds/migration.sql'), 'utf8'));
        }
        await connection.query(readFileSync(path.join(root, 'backend/prisma/migrations/9zzzzzzzzzzzzzzzzzzzz_revocable_gift_codes/migration.sql'), 'utf8'));
        for (const migration of ['9_add_movie_backdrop', '9_catalogue_editor', '9_session_removals', '9_user_roles', '9_user_session_version', '9z_add_cinemas', '9zz_rename_cinema_halls', '9zzz_add_specialty_halls', '9zzzz_enforce_3d_hall_format', '9zzzzz_rename_cinema_venues', '9zzzzzzzzzz_ticket_pricing']) {
          const sql = readFileSync(path.join(root, 'backend/prisma/migrations', migration, 'migration.sql'), 'utf8');
          await connection.query(sql);
        }
      }
    }
    const stamp = path.join(root, 'backend/node_modules/.demo-schedule-date');
    let today;
    if (refresh) {
      const [[row]] = await connection.query(
        'SELECT CAST(CURDATE() AS CHAR) AS today, EXISTS(SELECT 1 FROM sessions WHERE starts_at >= CURDATE() + INTERVAL 1 DAY) AS upcoming',
      );
      today = row.today;
      if (refresh === 'daily' && row.upcoming && existsSync(stamp) && readFileSync(stamp, 'utf8') === today) {
        refresh = false;
      }
    }
    if (prepare || refresh) {
      await connection.query(readFileSync(path.join(root, 'backend/prisma/migrations/9zzzzzzzzzzzzzzzzz_align_halls/migration.sql'), 'utf8'));
      const [mailColumns] = await connection.query("SHOW COLUMNS FROM booking_orders LIKE 'mail_status'");
      const [rates] = await connection.query("SHOW COLUMNS FROM ticket_pricing LIKE 'super_vip'");
      if (!rates.length) {
        await connection.query(readFileSync(path.join(root, 'backend/prisma/migrations/9zzzzzzzzzzzzzzzz_special_rates/migration.sql'), 'utf8'));
      }
      if (!mailColumns.length) {
        await connection.query(readFileSync(path.join(root, 'backend/prisma/migrations/9zzzzzzzzzzzz_ticket_mail/migration.sql'), 'utf8'));
      }
      const movies = readFileSync(path.join(root, 'database/movies.sql'), 'utf8');
      await connection.query(movies.slice(movies.indexOf('INSERT INTO movies')).replace(/ON DUPLICATE KEY UPDATE[\s\S]+$/, 'ON DUPLICATE KEY UPDATE id = id;'));
    }
    if (prepare) {
      const expansion = readFileSync(path.join(root, 'database/catalog-expansion.sql'), 'utf8');
      await connection.query(expansion);
      const localArtwork = readFileSync(path.join(root, 'database/localize-catalog-artwork.sql'), 'utf8');
      await connection.query(localArtwork);
    }
    const [columns] = await connection.query('SHOW COLUMNS FROM sessions');
    const missing = ['hall_id', 'language', 'subtitles', 'format'].filter(name => !columns.some(column => column.Field === name));
    if (missing.length) throw new Error(`Database needs a manual update: sessions.${missing.join(', ')}. Follow docs/upgrade-notes.md, then rerun this command.`);
    if (refresh) {
      const result = await refreshSessions(connection);
      writeFileSync(stamp, today);
      console.log(`Demo schedule: added ${result.added} upcoming sessions, including ${result.filled} in free slots. Skipped ${result.skipped} existing, conflicting or unavailable planned slots.`);
    }
    console.log('Database is ready.');
  } finally {
    await connection.end();
  }
}

async function prepareLegacyDatabase(connection) {
  for (const table of ['movies', 'halls', 'sessions', 'users']) {
    const [rows] = await connection.execute(
      'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [table],
    );
    if (rows.length) {
      console.log(`Keeping existing table: ${table}`);
      continue;
    }
    if (table === 'sessions') {
      const [halls] = await connection.query('SELECT id FROM halls WHERE id IN (1, 2)');
      if (halls.length !== 2) throw new Error('Demo sessions require halls 1 and 2. See README before importing into a customized database.');
    }
    console.log(`Creating missing table: ${table}`);
    await connection.query(readFileSync(path.join(root, `database/${table}.sql`), 'utf8'));
  }
  const [reviews] = await connection.execute(
    'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', ['reviews'],
  );
  if (!reviews.length) {
    await connection.query(readFileSync(path.join(root, 'backend/prisma/migrations/1_add_reviews/migration.sql'), 'utf8'));
    console.log('Created missing reviews table from the Prisma migration.');
  }
  for (const migration of ['5_add_hall_layouts_and_booked_seats', '6_add_booking_cancellation', '7_add_ticket_admission']) {
    await connection.query(readFileSync(path.join(root, 'backend/prisma/migrations', migration, 'migration.sql'), 'utf8'));
  }
  // Legacy databases have no Prisma migration history, and setup may run repeatedly.
  await connection.query(`
    ALTER TABLE booking_orders
      ADD COLUMN IF NOT EXISTS ticket_snapshot JSON NULL,
      ADD COLUMN IF NOT EXISTS total_cents INT UNSIGNED NULL
  `);
}

async function setup() {
  await Promise.all(['backend', 'frontend'].map(async directory => {
    if (!process.argv.includes('--clean') && dependenciesReady(path.join(root, directory))) {
      console.log(`${directory}: dependencies up to date.`);
      return;
    }
    await run('npm', ['ci', '--prefix', directory, '--prefer-offline', '--no-fund']);
  }));
  const envPath = path.join(root, 'backend/.env');
  if (!existsSync(envPath)) {
    copyFileSync(path.join(root, 'backend/.env.example'), envPath);
    console.log('Created backend/.env for the default local Compose database.');
  }
  const require = createRequire(path.join(root, 'backend/package.json'));
  const config = require('dotenv').parse(readFileSync(envPath));
  if (!config.DATABASE_URL) {
    const user = encodeURIComponent(config.DB_USER || 'kino_user');
    const password = encodeURIComponent(config.DB_PASSWORD || '');
    const host = config.DB_HOST || '127.0.0.1';
    const port = config.DB_PORT || '3308';
    const name = encodeURIComponent(config.DB_NAME || 'kino');
    const url = 'mysql://' + user + ':' + password + '@' + host + ':' + port + '/' + name;
    appendFileSync(envPath, '\nDATABASE_URL=' + JSON.stringify(url) + '\n');
    console.log('Added missing DATABASE_URL to backend/.env using its DB_* settings.');
  }
  if (!(process.env.JWT_SECRET ?? config.JWT_SECRET)?.trim()) {
    appendFileSync(envPath, '\nJWT_SECRET=' + randomBytes(32).toString('hex') + '\n');
    console.log('Generated a local JWT signing secret in backend/.env.');
  }
  if (!(process.env.TICKET_STAFF_KEY ?? config.TICKET_STAFF_KEY)?.trim()) {
    appendFileSync(envPath, '\nTICKET_STAFF_KEY=' + randomBytes(32).toString('hex') + '\n');
    console.log('Generated a local ticket admission key in backend/.env.');
  }
  await Promise.all([
    database(true, true),
    run('npm', ['run', 'prisma:generate'], path.join(root, 'backend')),
  ]);
  console.log('Setup complete. Run npm run dev. Existing SQL/Prisma migrations are managed separately; see README.md.');
}

async function dev() {
  if (!['backend', 'frontend'].every(dir => dependenciesReady(path.join(root, dir)))) {
    throw new Error('Dependencies missing or changed. Run npm run setup first.');
  }
  await database(false, 'daily');
  const children = [];
  let stopping = false;
  const stop = (code = 0) => {
    if (stopping) return;
    stopping = true;
    for (const child of children) {
      if (!child.pid) continue;
      if (windows) spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
      else {
        try { process.kill(-child.pid, 'SIGTERM'); } catch { /* Child already exited. */ }
      }
    }
    process.exitCode = code;
    console.log('Development processes stopped. Database stays running; npm run stop stops it.');
  };
  process.once('SIGINT', () => stop());
  process.once('SIGTERM', () => stop());
  for (const [directory, script] of [['backend', 'start:dev'], ['frontend', 'dev']]) {
    const child = launch('npm', ['run', script], {
      cwd: path.join(root, directory), stdio: 'inherit', detached: !windows,
    });
    children.push(child);
    child.once('error', error => { console.error(error.message); stop(1); });
    child.once('exit', code => { if (!stopping) stop(code || 1); });
  }
  console.log('Website: http://localhost:5173 | API: http://localhost:3000/api/movies | Mailpit: http://127.0.0.1:8025 | Ctrl+C stops both.');
}

try {
  switch (command) {
    case 'setup': await setup(); break;
    case 'dev': await dev(); break;
    case 'refresh-sessions': await database(false, true); break;
    case 'update': {
      const status = spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
      if (status.status !== 0) throw new Error('Could not check Git status.');
      if (status.stdout.trim()) throw new Error('Commit or stash local changes before npm run update. Stop npm run dev first.');
      await run('git', ['pull', '--ff-only']);
      await setup();
      break;
    }
    case 'stop': await run('docker', [...compose, 'stop']); break;
    case 'status': await run('docker', [...compose, 'ps']); break;
    default:
      console.log('Commands: npm run setup | dev | update | stop | db:status | db:refresh-sessions');
      if (command && !['--help', '-h'].includes(command)) process.exitCode = 1;
  }
} catch (error) {
  console.error(`\n${error.message}`);
  process.exitCode = 1;
}
