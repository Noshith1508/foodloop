const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const DB_FILE = process.env.FOODLOOP_DB_FILE || path.join(__dirname, 'data', 'db.json');

const DEFAULT_DATA = {
  users: [],
  foodPosts: [],
  nextIds: { users: 1, foodPosts: 1 }
};

let pool;
let initialization;

function getPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    if (process.env.VERCEL) {
      throw new Error('DATABASE_URL must be configured for Vercel deployments.');
    }
    return null;
  }

  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 1,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
      ...(process.env.VERCEL ? { ssl: { rejectUnauthorized: false } } : {})
    });
    pool.on('error', (error) => {
      console.error('Idle PostgreSQL client error:', error);
    });
  }

  return pool;
}

function ensureFileDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DATA, null, 2));
  }
}

async function ensureDB() {
  const pgPool = getPool();
  if (!pgPool) {
    ensureFileDB();
    return;
  }

  if (!initialization) {
    initialization = (async () => {
      await pgPool.query(`
        CREATE TABLE IF NOT EXISTS foodloop_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          data JSONB NOT NULL
        )
      `);
      await pgPool.query(
        'INSERT INTO foodloop_state (id, data) VALUES (1, $1::jsonb) ON CONFLICT (id) DO NOTHING',
        [JSON.stringify(DEFAULT_DATA)]
      );
    })().catch((error) => {
      initialization = null;
      throw error;
    });
  }

  await initialization;
}

async function readDB() {
  await ensureDB();
  const pgPool = getPool();

  if (pgPool) {
    const { rows } = await pgPool.query('SELECT data FROM foodloop_state WHERE id = 1');
    return rows[0].data;
  }

  return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
}

async function mutateDB(mutator) {
  await ensureDB();
  const pgPool = getPool();

  if (!pgPool) {
    const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
    const result = await mutator(db);
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
    return result;
  }

  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT data FROM foodloop_state WHERE id = 1 FOR UPDATE'
    );
    const db = rows[0].data;
    const result = await mutator(db);
    await client.query(
      'UPDATE foodloop_state SET data = $1::jsonb WHERE id = 1',
      [JSON.stringify(db)]
    );
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function nextId(data, collection) {
  const id = data.nextIds[collection]++;
  return id;
}

module.exports = { ensureDB, readDB, mutateDB, nextId };
