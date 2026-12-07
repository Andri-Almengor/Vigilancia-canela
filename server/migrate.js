import { db,migrate } from './db.js';
try{await migrate();console.log('Migraciones aplicadas');}catch{console.error('Error de migración');process.exitCode=1;}finally{await db.end();}
