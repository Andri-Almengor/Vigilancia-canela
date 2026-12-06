import test from 'node:test';
import assert from 'node:assert/strict';
import {changeZoom,constrainView} from '../public/zoom.js';
test('zoom digital limitado a 1×–4× y desplazamiento acotado',()=>{
 assert.deepEqual(constrainView({scale:5,x:999,y:-999},320,180),{scale:4,x:480,y:-270});
 assert.deepEqual(changeZoom({scale:2,x:100,y:-20},1,320,180),{scale:1,x:0,y:0});
 assert.deepEqual(changeZoom({scale:1,x:0,y:0},2,320,180,50,-20),{scale:2,x:-50,y:20});
});
