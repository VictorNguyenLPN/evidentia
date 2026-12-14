const path = require('node:path');
const { Pool } = require('pg');
const { drizzle } = require('drizzle-orm/node-postgres');
const migrator = require('drizzle-orm/node-postgres/migrator');
const { PGVECTOR_HINT } = require('./errorHint');
const { assertPgSearchReady, PgSearchNotReadyError } = require('./pgSearchGuard');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set, please set it in your environment variables.');
}

const client = new Pool({ connectionString: process.env.DATABASE_URL });

const db = drizzle(client);

const appPassword = process.env.POSTGRES_APP_PASSWORD;

const provisionAppRole = async (password) => {
  const connection = await client.connect();
  try {
    await connection.query('BEGIN');
    await connection.query("SELECT set_config('evidentia.app_password', $1, true)", [password]);
    await connection.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'evidentia_app') THEN
          CREATE ROLE evidentia_app;
        END IF;

        EXECUTE format(
          'ALTER ROLE evidentia_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L',
          current_setting('evidentia.app_password')
        );
      END
      $$;

      GRANT USAGE ON SCHEMA public TO evidentia_app;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO evidentia_app;
      GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO evidentia_app;
    `);
    await connection.query('COMMIT');
  } catch (error) {
    await connection.query('ROLLBACK');
    throw error;
  } finally {
    connection.release();
  }
};

const runMigrations = async () => {
  if (appPassword !== undefined && !/^[\w-]{32,}$/.test(appPassword)) {
    throw new Error('POSTGRES_APP_PASSWORD must use at least 32 URL-safe characters.');
  }

  console.log('[Database] Start to migration...');
  await migrator.migrate(db, {
    migrationsFolder: path.join(__dirname, './migrations'),
  });
  await assertPgSearchReady((text) => client.query(text));
  if (appPassword) await provisionAppRole(appPassword);

  console.log('✅ database migration pass.');
  console.log('-------------------------------------');
  process.exit(0);
};

runMigrations().catch((err) => {
  if (err instanceof PgSearchNotReadyError) {
    console.error(err.message);
    process.exit(1);
  }

  console.error(
    '❌ Database migrate failed. Please check your database is valid and DATABASE_URL is set correctly. The error detail is below:',
  );
  console.error(err);

  if (err.message.includes('extension "vector" is not available')) {
    console.info(PGVECTOR_HINT);
  }

  process.exit(1);
});
