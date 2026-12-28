// The database: Postgres at Neon, asked over HTTPS, so there is no connection to keep open between requests.
import { neon } from '@neondatabase/serverless';
import { STEPS } from './schema.js';

export const TAKEN = '23P01';            // Postgres's word for: this overlaps a meeting that is already there
export const TWICE = '23505';            // ... and for: this is already in the table
const NO_TABLE = '42P01';

export function openDatabase(address) {
  const sql = neon(address);
  const db = {
    /** All rows of one statement. */
    rows: (text, ...values) => sql.query(text, values),
    /** The first row, or null. */
    one: async (text, ...values) => (await sql.query(text, values))[0] || null,
    /** Several statements, all or nothing: [[text, ...values], ...]. Returns the rows of each. */
    all: (list) => sql.transaction(list.map(([text, ...values]) => sql.query(text, values))),
  };

  async function stepsDone() {
    try { return (await db.one('select coalesce(max(n), 0)::int as n from steps')).n; } catch (e) {
      if (e.code !== NO_TABLE) throw e;
      try { await db.rows('create table if not exists steps (n int primary key)'); } catch (other) { if (other.code !== TWICE) throw other; }
      return 0;
    }
  }
  async function prepare() {
    for (let n = await stepsDone(); n < STEPS.length; n++) {
      try {
        await db.all([['lock table steps'], ['insert into steps (n) values ($1)', n + 1], ...STEPS[n].map((step) => [step])]);
      } catch (e) { if (e.code !== TWICE) throw e; }           // another copy of the server got there first
    }
  }
  let ready = null;
  /** Makes the tables when they are missing. Asked before every request, done once. */
  db.ready = () => (ready ||= prepare().catch((e) => { ready = null; throw e; }));
  return db;
}
