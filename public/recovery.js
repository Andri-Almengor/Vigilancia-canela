export const MAX_RETRIES=6;
export function retryDelay(attempt,random=Math.random){
 return Math.min(30000,1000*2**Math.max(0,attempt-1))*(0.8+random()*0.4);
}
export function mayRecover({attempt,visible,live,connected,available}){
 return attempt<MAX_RETRIES&&visible&&live&&connected&&available;
}
