import test from 'node:test';
import assert from 'node:assert/strict';
import {make,input,tick,view,target,count,clear} from '../game.js';

function advance(s,ticks){
  for(let j=0;j<ticks;j++)tick(s);
}
function arrive(s,i){
  input(s,i,['go',...target(s,i)]);
}
test('eleven matched pairs, five shared builds and a stable end state',()=>{
  const s=make();
  let pairs=0;
  for(let site=0;site<5;site++){
    assert.equal(s.stage,site);
    for(let j=0;j<count(s);j++){
      arrive(s,0);advance(s,150);
      assert.equal(s.lit[0],true);
      assert.equal(s.pair,j);
      arrive(s,1);advance(s,150);
      assert.equal(s.pair,j+1);
      pairs++;
    }
    arrive(s,0);advance(s,250);
    assert.equal(s.charge,0);
    arrive(s,1);advance(s,330);
  }
  assert.equal(pairs,11);
  assert.equal(s.won,true);
  const final=structuredClone(view(s));
  advance(s,90);
  assert.deepEqual(view(s),final);
});
test('saves and commands are validated, bounds and neutral input work',()=>{
  for(const n of [99,-1,.8,'3',null,5])assert.equal(make(n).stage,0);
  const s=make(3);
  assert.equal(s.stage,3);
  for(const v of [null,[],['go',1],['go',2,-1],['move',NaN,0],['jump',0,1]])input(s,0,v);
  assert.equal(s.moves[0],null);
  input(s,0,['move',1,1]);advance(s,300);
  assert.deepEqual(s.players[0],[.86,.57]);
  clear(s,0);advance(s,20);
  assert.deepEqual(s.players[0],[.86,.57]);
})
