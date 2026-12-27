import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {usageSchema} from '../server/usage.js';
import {subscriptionSchema,validPushEndpoint} from '../server/push.js';
test('Zod 4 preserves UUID validation, strict schemas, and error identity',()=>{
 const uuid=z.string().uuid(),id=randomUUID();
 assert.equal(uuid.parse(id),id);
 assert.throws(()=>uuid.parse('not-a-uuid'),z.ZodError);
 const event=z.object({kind:z.enum(['motion','sound'])}).strict();
 assert.deepEqual(event.parse({kind:'motion'}),{kind:'motion'});
 assert.throws(()=>event.parse({kind:'motion',image:'forbidden'}),z.ZodError);
 assert.throws(()=>event.parse({kind:'other'}),z.ZodError);
 const caps=z.object({video:z.boolean(),microphone:z.boolean(),speaker:z.boolean()}).refine(v=>v.video||v.microphone||v.speaker);
 assert.equal(caps.safeParse({video:false,microphone:false,speaker:false}).success,false);
 assert.equal(caps.safeParse({video:'true',microphone:false,speaker:false}).success,false);
});
test('usage counters and defaults remain bounded after migration',()=>{
 assert.deepEqual(usageSchema.parse({received:10,sent:2}),{received:10,sent:2,relay:0});
 const sync=usageSchema.extend({id:z.string().uuid()});
 assert.equal(sync.safeParse({id:randomUUID(),received:1,sent:0,relay:0,direct:1}).success,true);
 for(const received of [-1,1.5,1e13+1,NaN,'100'])assert.equal(usageSchema.safeParse({received,sent:0}).success,false);
});
test('push validation rejects malformed endpoint and empty preferences',()=>{
 assert.equal(validPushEndpoint('https://127.0.0.1/internal'),false);
 assert.equal(subscriptionSchema.safeParse({endpoint:'https://127.0.0.1/internal',keys:{p256dh:'x',auth:'x'},preferences:{motion:false,sound:false,presence:false}}).success,false);
});
