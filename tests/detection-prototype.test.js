import test from 'node:test';
import assert from 'node:assert/strict';

import {motionScore,soundScore,detectionGate} from '../public/detection.js';

test('motion score detects change, ignores initial or invalid frames',()=>{
 assert.equal(motionScore(null,[255]),0);
 assert.equal(motionScore([0,255],[0,255]),0);
 assert.equal(motionScore([0,0],[255,255]),1);
 assert.equal(motionScore([0],[NaN]),0);
 assert.equal(motionScore([0],[0,1]),0);
});
test('sound score uses normalized RMS, not stored audio',()=>{
 assert.equal(soundScore([0,0]),0);
 assert.equal(soundScore([-.5,.5]),.5);
 assert.equal(soundScore([NaN]),0);
});
test('opt-in, pause, sensitivity and cooldown fail closed',()=>{
 assert.equal(detectionGate()(1,0),false);
 assert.equal(detectionGate({enabled:true,paused:true})(1,0),false);
 assert.equal(detectionGate({enabled:true,sensitivity:0})(.1,0),false);
 const gate=detectionGate({enabled:true,sensitivity:100,cooldownMs:15000});
 assert.equal(gate(.1,0),true);
 assert.equal(gate(1,14999),false);
 assert.equal(gate(1,15000),true);
 assert.equal(gate(NaN,30000),false);
});
