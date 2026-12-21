const test = require('node:test')
const assert = require('node:assert/strict')
const {score,stats,mix,norm}=require('./game.js')
const songs=[{p:2},{p:0},{p:1}]
const perfect={songs,votes:[[2,0,1],[2,0,1],[2,0,1]]}
test('Oma biisi ei tuo pisteitä',()=>{
 assert.deepEqual(score(perfect,false).map(x=>x.points),[2,2,2])
 assert.deepEqual(score(perfect,true).map(x=>x.points),[4,4,4])
})
test('Yksin oikein ja tunnistamatta jäänyt biisi',()=>{
 const round={songs,votes:[[2,0,1],[0,2,1],[2,1,0]]}
 assert.deepEqual(score(round,false).map(x=>x.points),[2,0,0])
 assert.deepEqual(score(round,true).map(x=>x.points),[7,0,0])
 const result=stats({players:[0,1,2],history:[round,perfect]})
 assert.equal(result.totals[0].points,4)
 assert.equal(result.pair[0][1],2)
})
test('Sekoittaminen säilyttää kaikki kappaleet',()=>{
 for(let i=3;i<=20;i++){
  const ids=Array.from({length:i},(_,p)=>p)
  assert.deepEqual(mix(ids).sort((a,b)=>a-b),ids)
 }
 assert.equal(norm('  ÄÄNI   YÖ '),norm('ääni yö'))
})
