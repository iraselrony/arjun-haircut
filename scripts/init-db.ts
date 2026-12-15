import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Pool } from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const sql = readFileSync(join(here, 'schema.sql'), 'utf8');

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');

const pool = new Pool({
  connectionString: url.replace(/^["']|["']$/g, '').split('?')[0] + '?sslmode=require',
});

const res = await pool.query(sql);
console.log('schema applied');

const barbers = await pool.query('select name, is_active from salon_barbers order by created_at');
console.log('barbers:', barbers.rows);

const settings = await pool.query('select * from salon_settings where id = 1');
console.log('settings:', settings.rows[0]);

await pool.end();
