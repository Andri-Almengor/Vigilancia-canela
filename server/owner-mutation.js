// Serialize security-sensitive owner writes with login/password changes.
export async function ownerMutation(db,hash,action){
 const c=await db.connect();
 try{
  await c.query('BEGIN');
  const owner=(await c.query('SELECT password_hash FROM owner FOR UPDATE')).rows[0];
  const session=owner&&hash&&(await c.query('SELECT 1 FROM sessions WHERE token_hash=$1 AND expires_at>now() FOR SHARE',[hash])).rowCount;
  if(!session){await c.query('ROLLBACK');return {authorized:false};}
  const value=await action(c,owner);
  await c.query('COMMIT');return {authorized:true,value};
 }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
}
