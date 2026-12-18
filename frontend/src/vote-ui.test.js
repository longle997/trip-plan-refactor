import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('poll ballot belongs to signed-in eligible account and reset belongs only to owner', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Vote } = await server.ssrLoadModule('/src/Vote.jsx')
    const trip = { polls: [{ id:'p',title:'Ăn gì',category:'activity',completed:false,options:[{id:'a',name:'Phở'},{id:'b',name:'Bún'}],members:[{id:'owner',name:'Long',email:'long@example.test',optionId:'a'},{id:'editor',name:'An',email:'an@example.test',optionId:null}] }] }
    const props={trip,busy:false,modal:{},pollAction(){},onImport(){}}
    const viewer=renderToStaticMarkup(React.createElement(Vote,{...props,role:'viewer',user:null}))
    assert.doesNotMatch(viewer,/class="button button-primary"[^>]*>Bình chọn<|>Đặt lại phiếu<|long@example.test|an@example.test/)
    const editor=renderToStaticMarkup(React.createElement(Vote,{...props,role:'editor',user:{id:'editor'}}))
    assert.match(editor,/class="button button-primary"[^>]*>Bình chọn</); assert.match(editor,/an@example.test/); assert.doesNotMatch(editor,/>Đặt lại phiếu</)
    assert.match(editor,/aria-label="Bình chọn Ăn gì"/)
    const owner=renderToStaticMarkup(React.createElement(Vote,{...props,role:'owner',user:{id:'owner'}}))
    assert.match(owner,/>Đặt lại phiếu</); assert.doesNotMatch(owner,/class="button button-primary"[^>]*>Bình chọn</)
    assert.match(owner,/aria-label="Sửa bình chọn Ăn gì"/)
    assert.match(owner,/aria-label="Xóa bình chọn Ăn gì"/)
    assert.match(owner,/aria-label="Nhập Phở từ bình chọn Ăn gì"/)
    assert.match(owner,/aria-label="Đặt lại phiếu của Long trong bình chọn Ăn gì"/)
    const unrelated=renderToStaticMarkup(React.createElement(Vote,{...props,role:'editor',user:{id:'other'}}))
    assert.doesNotMatch(unrelated,/class="button button-primary"[^>]*>Bình chọn</)
  } finally { await server.close() }
})

test('poll results display percentages of ballots and preserve zero-vote results', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Vote } = await server.ssrLoadModule('/src/Vote.jsx')
    const poll = { id: 'p', title: 'Ăn gì', category: 'activity', options: [{ id: 'a', name: 'Phở' }, { id: 'b', name: 'Bún' }], members: [{ id: '1', name: 'An', optionId: 'a' }, { id: '2', name: 'Bình', optionId: 'b' }, { id: '3', name: 'Chi', optionId: null }] }
    const render = item => renderToStaticMarkup(React.createElement(Vote, { trip: { polls: [item] }, role: 'viewer', busy: false, modal: {} }))
    const results = render(poll)
    assert.equal((results.match(/1 phiếu \(50%\)/g) || []).length, 2)
    assert.equal((results.match(/aria-label="Đã bình chọn"/g) || []).length, 2)
    const empty = render({ ...poll, members: poll.members.map(member => ({ ...member, optionId: null })) })
    assert.equal((empty.match(/0 phiếu \(0%\)/g) || []).length, 2)
    assert.doesNotMatch(empty, /NaN|Dẫn đầu/)
  } finally { await server.close() }
})
