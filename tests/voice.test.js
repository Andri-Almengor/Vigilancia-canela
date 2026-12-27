import test from 'node:test';import assert from 'node:assert/strict';import {voiceReceiver,MAX_TAP_TALK_MS} from '../public/voice.js';
test('receptor único automático, principal explícito y sin fallback si está offline',()=>{
 const a={id:'a',speaker:true,enabled:true,online:false},b={id:'b',speaker:true,enabled:true,online:true};
 assert.equal(voiceReceiver([a]),a);assert.equal(voiceReceiver([a,b]),null);
 assert.equal(voiceReceiver([a,{...b,enabled:false}]),a);
 const primary={...a,primary_audio:true};assert.equal(voiceReceiver([primary,b]),primary);
 assert.equal(voiceReceiver([{...a,speaker:false}]),null);assert.equal(MAX_TAP_TALK_MS,60000);
});
