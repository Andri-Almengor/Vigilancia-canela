import {z} from 'zod';
const counter=z.number().int().min(0).max(1e13);
export const usageSchema=z.object({received:counter,sent:counter,relay:counter.default(0),direct:counter.optional()});
export function usageIncrement(old,p){
 const previous={received:Number(old.bytes_received),sent:Number(old.bytes_sent),relay:Number(old.relay_bytes),direct:Number(old.direct_bytes)};
 const next={received:p.received,sent:p.sent,relay:p.relay,direct:p.direct??previous.direct};
 // Late cumulative snapshots must not re-add bytes. Never classify more than observed.
 if(Object.keys(next).some(k=>next[k]<previous[k]))return null;
 const diff=Object.fromEntries(Object.keys(next).map(k=>[k,next[k]-previous[k]]));
 if(diff.relay+diff.direct>diff.received+diff.sent)return null;
 return {next,diff};
}
export async function saveUsage(db,id,p){
 const client=await db.connect();
 try{
  await client.query('BEGIN');
  const row=(await client.query('SELECT bytes_received,bytes_sent,relay_bytes,direct_bytes FROM usage_sessions WHERE id=$1 FOR UPDATE',[id])).rows[0];
  const update=row&&usageIncrement(row,p);
  if(update){
   const {next,diff}=update;
   if(diff.received+diff.sent>0){
    await client.query("INSERT INTO usage_daily(day,session_id,received,sent,relay,direct) VALUES((now() AT TIME ZONE 'America/Costa_Rica')::date,$1,$2,$3,$4,$5) ON CONFLICT(day,session_id) DO UPDATE SET received=usage_daily.received+excluded.received,sent=usage_daily.sent+excluded.sent,relay=usage_daily.relay+excluded.relay,direct=usage_daily.direct+excluded.direct",[id,diff.received,diff.sent,diff.relay,diff.direct]);
    await client.query('UPDATE usage_sessions SET bytes_received=$2,bytes_sent=$3,relay_bytes=$4,direct_bytes=$5,updated_at=now() WHERE id=$1',[id,next.received,next.sent,next.relay,next.direct]);
   }
  }
  await client.query('COMMIT');
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}
const periods={today:"today",week:"today-6",month:"date_trunc('month',today)::date"};
export async function usageReport(db,period,device=null){
 if(!Object.hasOwn(periods,period))throw new Error('Período inválido');
 const query="WITH local_day AS (SELECT (now() AT TIME ZONE 'America/Costa_Rica')::date AS today), bounds AS (SELECT "+periods[period]+" AS first,today FROM local_day), days AS (SELECT generate_series(first,today,interval '1 day')::date AS day FROM bounds), grouped AS (SELECT u.day,s.device_id,coalesce(d.name,'Dispositivo eliminado') AS name,sum(u.received)::text AS received,sum(u.sent)::text AS sent,sum(u.relay)::text AS relay,sum(u.direct)::text AS direct FROM usage_daily u JOIN usage_sessions s ON s.id=u.session_id LEFT JOIN devices d ON d.id=s.device_id CROSS JOIN bounds b WHERE u.day BETWEEN b.first AND b.today AND ($1::uuid IS NULL OR s.device_id=$1) GROUP BY u.day,s.device_id,d.name) SELECT days.day::text AS day,g.device_id,g.name,g.received,g.sent,g.relay,g.direct FROM days LEFT JOIN grouped g ON g.day=days.day ORDER BY days.day,g.device_id";
 const rows=(await db.query(query,[device])).rows;
 const empty=()=>({received:0,sent:0,relay:0,direct:0,unknown:0,total:0});
 const days=new Map(),devices=new Map(),totals=empty();
 for(const row of rows){
  if(!days.has(row.day))days.set(row.day,{day:row.day,...empty()});
  if(row.received===null||row.received===undefined)continue;
  const key=row.device_id||'removed';
  if(!devices.has(key))devices.set(key,{id:row.device_id,name:row.name,...empty()});
  const values={received:Number(row.received),sent:Number(row.sent),relay:Number(row.relay),direct:Number(row.direct)};
  values.total=values.received+values.sent;values.unknown=Math.max(0,values.total-values.relay-values.direct);
  for(const bucket of [totals,days.get(row.day),devices.get(key)])for(const [k,v] of Object.entries(values))bucket[k]+=v;
 }
 return {period,timezone:'America/Costa_Rica',totals,days:[...days.values()],devices:[...devices.values()].sort((a,b)=>b.total-a.total)};
}
export async function monthlyRelay(db){
 const result=await db.query("SELECT coalesce(sum(relay),0)::text AS total FROM usage_daily WHERE day>=date_trunc('month',now() AT TIME ZONE 'America/Costa_Rica')::date AND day<=(now() AT TIME ZONE 'America/Costa_Rica')::date");
 return Number(result.rows[0].total);
}
