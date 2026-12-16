import {test} from 'node:test';
import assert from 'node:assert/strict';
import {make,input,view,ray} from '../public/rules.js';
test('two observers can finish all apparatuses with only information available to the players',()=>{
  for(let trial=0;trial<64;trial++){
    const s=make();
    const turn=(i,kind,n)=>input(s,i,{kind,n,stage:s.stage});
    for(const i of [1,0]){
      const clue=view(s,1-i).tele;
      for(const n of clue)turn(i,'key',n);
      turn(i,'send');
    }
    assert.equal(s.stage,1);
    for(const i of [0,1]){
      const targets=view(s,1-i).dials;
      for(let j=0;j<3;j++){
        const diff=(targets[j]-view(s,i).hands[j]+8)%8;
        for(let k=0;k<diff;k++)turn(i,'dial',j);
      }
      turn(i,'send');
    }
    assert.equal(s.stage,2);
    assert.equal(turn(0,'send'),false);
    for(const [i,required] of [0,0,1,1,0,0].entries()){
      assert.equal(turn(1-i%2,'mirror',i),false);
      if(s.mirrors[i]!==required)turn(i%2,'mirror',i);
    }
    assert.ok(ray(s.mirrors).lit);
    turn(1,'send');turn(0,'send');assert.ok(s.won);
  }
});
test('invalid events and a repeated solution cannot skip chapters',()=>{
  const s=make();
  for(const n of [-1,9,NaN,0.3])assert.equal(input(s,0,{kind:'key',stage:0,n}),false);
  for(const n of s.tele[0])input(s,0,{kind:'key',stage:0,n});
  input(s,0,{kind:'send',stage:0});
  assert.equal(input(s,0,{kind:'key',stage:0,n:2}),false);
  assert.equal(s.stage,0);
});
