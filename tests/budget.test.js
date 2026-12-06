import test from 'node:test';
import assert from 'node:assert/strict';
import {turnBudget,budgetDecision} from '../server/budget.js';
test('TURN requiere autorización y presupuesto disponible',()=>{
 assert.equal(turnBudget({}),100e9);
 assert.equal(turnBudget({TURN_ESTIMATED_LIMIT_GB:'0'}),0);
 assert.throws(()=>turnBudget({TURN_ESTIMATED_LIMIT_GB:'abc'}));
 assert.equal(budgetDecision('auto',false,0,100),'stun');
 assert.equal(budgetDecision('relay',false,0,100),'blocked');
 assert.equal(budgetDecision('relay',true,100,100),'blocked');
 assert.equal(budgetDecision('auto',true,100,100),'stun');
 assert.equal(budgetDecision('auto',true,99,100),'auto');
});
