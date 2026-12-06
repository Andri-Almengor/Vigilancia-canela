export const MAX_RETRIES=6;
export const RECOVERY_WINDOW_MS=600000;
export const STALL_MS=24000;
export function retryDelay(attempt,random=Math.random){
 return Math.min(30000,1000*2**Math.max(0,attempt-1))*(0.8+random()*0.4);
}
export function mayRecover({attempt,visible,live,connected,available}){
 return attempt<MAX_RETRIES&&visible&&live&&connected&&available;
}
export function recoveryAction({attempt,elapsed,visible,live,connected,available}){
 if(!visible||!live||attempt>=MAX_RETRIES||elapsed>=RECOVERY_WINDOW_MS)return 'stop';
 return connected&&available?'retry':'wait';
}
export function mediaStall(previous,now,advanced,connected,kind){
 if(!connected||kind!=='video')return {since:null,recover:false};
 const since=advanced||previous==null?now:previous;
 return {since,recover:now-since>=STALL_MS};
}
