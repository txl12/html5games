import test from 'node:test';
import assert from 'node:assert/strict';
import {make,input,view,role} from '../public/rules.js';
const play=(s,i,hall,power=false)=>input(s,i,{turn:s.turn,action:'play',hall,power});
const next=(s,i)=>input(s,i,{turn:s.turn,action:'next'});
test('selection is private until both commit and stale actions never change rounds',()=>{
  const s=make();
  for(const n of [null,-1,'1',3,NaN])assert.equal(play(s,0,n),false);
  const before=view(s,1);
  assert.ok(play(s,0,2,true));
  assert.deepEqual(view(s,1),{...before,locked:[true,false]});
  assert.equal(play(s,0,0),false);
  assert.ok(play(s,1,2));assert.deepEqual(s.scores,[0,2]);
  assert.ok(next(s,0));assert.equal(next(s,0),false);assert.ok(next(s,1));
  assert.equal(input(s,0,{turn:0,action:'play',hall:0,power:false}),false);
  assert.equal(play(s,0,0,true),false);
});
test('night powers, takeover, equal lots and complete replayable match',()=>{
  const s=make();
  for(let n=0;n<8;n++){
    const a=+(n>=4),b=1-a;
    assert.equal(role(s.turn,a),'怪盗');
    const points=view(s,b).values[0];assert.equal(points,s.lots[n%4][0]);
    assert.ok(play(s,a,0,n%4===0));assert.ok(play(s,b,2,n%4===1));
    assert.equal(s.reveal.gain,n%4===1?2:points*(n%4===0?2:1));
    assert.equal(s.reveal.winner,n%4===1?b:a);
    next(s,b);next(s,a);
  }
  assert.ok(s.won);assert.equal(s.scores[0],s.scores[1]);
  assert.equal(s.log.length,8);assert.equal(play(s,1,2),false);
});
