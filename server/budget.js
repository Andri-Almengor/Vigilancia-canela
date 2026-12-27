export function turnBudget(env=process.env){
 const value=Number(env.TURN_ESTIMATED_LIMIT_GB??'100');
 if(!Number.isFinite(value)||value<0||value>10000)throw new Error('TURN_ESTIMATED_LIMIT_GB inválido');
 return Math.floor(value*1e9);
}
export function budgetDecision(mode,enabled,used,limit){
 if(mode==='stun')return 'stun';
 if(!enabled||used>=limit)return mode==='relay'?'blocked':'stun';
 return mode;
}
