const { Pool } = require('pg');

const TIMEOUT_MS = 3000;

const checkReadiness = async ({ checkDatabase, fetchPage }) => {
  await Promise.all([checkDatabase(), fetchPage()]);
};

const main = async () => {
  if (!process.env.DATABASE_URL) throw new Error('Database target missing');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: TIMEOUT_MS,
    max: 1,
    query_timeout: TIMEOUT_MS,
  });
  try {
    await checkReadiness({
      checkDatabase: () => pool.query('SELECT 1'),
      fetchPage: async () => {
        const response = await fetch(`http://127.0.0.1:${process.env.PORT || 3210}/signin`, {
          redirect: 'manual',
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        await response.body?.cancel();
        if (response.status !== 200) throw new Error('Sign-in unavailable');
      },
    });
  } finally {
    await pool.end();
  }
};

if (require.main === module) {
  main().catch(() => {
    console.error('Application HTTP or database readiness failed');
    process.exitCode = 1;
  });
}

module.exports = { checkReadiness };
