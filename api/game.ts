import pg from 'pg';
import { makeChain } from '../server/chain.js';
import { handler } from '../server/http.js';
import { postgresStore } from '../server/store.js';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
export default handler(postgresStore(pool), makeChain());
