// Resolve a single receiver consistently on client and server; never fall back to a different
// speaker when an explicit primary is offline. No credentials or media are persisted.
export const MAX_TAP_TALK_MS=60000;
export function voiceReceiver(devices){
 const eligible=devices.filter(d=>d.enabled&&d.speaker);
 return eligible.find(d=>d.primary_audio)||(eligible.length===1?eligible[0]:null);
}
