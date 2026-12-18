import test from 'node:test'
import assert from 'node:assert/strict'
import { syncPollMembers, validatePollDraft, castPollVote, resetPollVote } from './polls.js'
const person = (id, name) => ({ id, name })
const people = [person('a','An'), person('b','Binh')]
const base = {id:'p',title:'Ăn gì',category:'activity',options:[{id:'x',name:'Phở'},{id:'y',name:'Bún'}],members:people.map(p=>({...p,optionId:null})),completed:false,optionsLocked:false}
test('poll choices are distinct, nonempty, and use supported categories', () => {
  assert.throws(()=>validatePollDraft({title:'',category:'activity',options:[{name:'a'},{name:'b'}]}))
  assert.throws(()=>validatePollDraft({title:'T',category:'activity',options:[{name:'A'},{name:' a '}]}))
  assert.throws(()=>validatePollDraft({title:'T',category:'other',options:[{name:'A'},{name:'B'}]}))
  assert.equal(validatePollDraft({title:'T',category:'activity',options:[{name:'A'},{name:'B'}]}).options.length,2)
})
test('poll vote cannot be overwritten, completed polls freeze members and reset resynchronizes', () => {
 let p=castPollVote(base,'a','x'); assert.throws(()=>castPollVote(p,'a','y')); p=castPollVote(p,'b','y'); assert.equal(p.completed,true)
 assert.deepEqual(syncPollMembers(p,[person('a','An'),person('c','Chi')]),p)
 p=resetPollVote(p,'a',[person('a','An'),person('c','Chi')]); assert.equal(p.completed,false);assert.deepEqual(p.members.map(x=>x.id),['a','c']);assert.equal(p.members[0].optionId,null)
})
test('incomplete polls follow member changes and zero members are not complete',()=>{
 const p=castPollVote(base,'a','x');const q=syncPollMembers(p,[people[0]]);assert.equal(q.completed,true);assert.equal(syncPollMembers(base,[]).completed,false)
})
