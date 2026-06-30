const { Pool } = require('pg');

// Use Render's environment variable if it exists, otherwise use local fallback settings
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

module.exports = pool;