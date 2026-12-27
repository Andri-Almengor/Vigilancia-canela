import pg from 'pg';
import { readFile } from 'node:fs/promises';
if(!process.env.DATABASE_URL) throw new Error('DATABASE_URL obligatoria');
export const db=new pg.Pool({connectionString:process.env.DATABASE_URL,max:4,connectionTimeoutMillis:15000,idleTimeoutMillis:30000});
db.on('error',()=>console.error('Conexión PostgreSQL interrumpida'));
export async function migrate(){
  const c=await db.connect();
  try {
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(728140)');
    await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz DEFAULT now())');
    for(const version of ['001','002','003','004','005','006','007','008','009']){
      const applied=await c.query('SELECT version FROM schema_migrations WHERE version=$1',[version]);
      if(!applied.rowCount){
        await c.query(await readFile(new URL('../database/'+version+'.sql',import.meta.url),'utf8'));
        await c.query('INSERT INTO schema_migrations(version) VALUES ($1)',[version]);
      }
    }
    await c.query('COMMIT');
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
