const { Pool } = require('pg');
require('dotenv').config();

const dbPassword = process.env.PGPASSWORD ?? process.env.DB_PASSWORD ?? '';

const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: {
        rejectUnauthorized: false,
      },
    })
  : new Pool({
      user: process.env.PGUSER || process.env.DB_USER || 'postgres',
      password: String(dbPassword),
      database: process.env.PGDATABASE || process.env.DB_NAME || 'gymnasyum_db',
      host: process.env.PGHOST || process.env.DB_HOST || 'localhost',
      port: Number(process.env.PGPORT || process.env.DB_PORT || 5432),
    });

module.exports = pool;