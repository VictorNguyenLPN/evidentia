import path from 'node:path';

import { sql } from 'drizzle-orm';
import { migrate as neonMigrate } from 'drizzle-orm/neon-serverless/migrator';
import { migrate as nodeMigrate } from 'drizzle-orm/node-postgres/migrator';

import { loadDevelopmentEnv } from '../_shared/loadDevelopmentEnv.mts';
// @ts-ignore tsrs handle esm import cjs and compatibility issues
import { DB_FAIL_INIT_HINT, DUPLICATE_EMAIL_HINT, PGVECTOR_HINT } from './errorHint';
// @ts-ignore tsrs handle esm import cjs and compatibility issues
import { assertPgSearchReady, PgSearchNotReadyError } from './pgSearchGuard';
import { runWithLockRetry } from './retry';

loadDevelopmentEnv();

const migrationsFolder = path.join(__dirname, '../../packages/database/migrations');

const runMigrations = async (connectionString: string) => {
  const target = URL.parse(connectionString);
  if (!target) throw new Error('Invalid database connection URL');
  console.log('Database migration target: %s%s', target.host, target.pathname);
  const { serverDB } = await import('../../packages/database/src/server');

  const time = Date.now();
  await runWithLockRetry(async () => {
    if (process.env.DATABASE_DRIVER === 'node') {
      await nodeMigrate(serverDB, { migrationsFolder });
    } else {
      await neonMigrate(serverDB, { migrationsFolder });
    }
  });
  await assertPgSearchReady((text: string) => serverDB.execute(sql.raw(text)));

  console.log('✅ database migration pass. use: %s ms', Date.now() - time);

  process.exit(0);
};

const connectionString = process.env.DATABASE_URL;

// only migrate database if the connection string is available
if (connectionString) {
  runMigrations(connectionString).catch((err) => {
    if (err instanceof PgSearchNotReadyError) {
      console.error(err.message);
      process.exit(1);
    }

    console.error('❌ Database migrate failed:', err);

    const errMsg = err.message as string;

    const constraint = (err as { constraint?: string })?.constraint;

    if (errMsg.includes('extension "vector" is not available')) {
      console.info(PGVECTOR_HINT);
    } else if (constraint === 'users_email_unique' || errMsg.includes('users_email_unique')) {
      console.info(DUPLICATE_EMAIL_HINT);
    } else if (errMsg.includes(`Cannot read properties of undefined (reading 'migrate')`)) {
      console.info(DB_FAIL_INIT_HINT);
    }

    process.exit(1);
  });
} else {
  console.log('🟢 not find database env or in desktop mode, migration skipped');
}
