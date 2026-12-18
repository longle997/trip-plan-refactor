import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { sheets } from './excelImport.js'
import { mapUrl } from './model.js'

const food = {
  id: 'f', name: 'Tư Béo', location: '321 Hai Bà Trưng', priceText: '150k', hours: '10:00', eaten: false,
  photos: [{ id: 'a', url: '/a.png', name: 'menu-a' }, { id: 'b', url: '/b.png', name: 'menu-b' }],
}

test('check-in cards expose photos to viewers and image actions only to editors', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Favourite } = await server.ssrLoadModule('/src/Favourite.jsx')
    const trip = { checkIns: [{ id: 'c', place: 'Langbiang', location: 'Đà Lạt', photos: [{ id: 'p', url: '/photo.png' }] }], foodPlaces: [] }
    const props = { trip, busy: false, save() {}, modal: { open() {} } }
    const editor = renderToStaticMarkup(React.createElement(Favourite, { ...props, editable: true }))
    const viewer = renderToStaticMarkup(React.createElement(Favourite, { ...props, editable: false }))
    assert.match(editor, /Xem ảnh địa điểm 1/)
    assert.match(editor, /Thêm ảnh/)
    assert.match(viewer, /Xem ảnh địa điểm 1/)
    assert.doesNotMatch(viewer, /Thêm ảnh/)
    assert.doesNotMatch(editor, /favourite-number/)
  } finally { await server.close() }
})

test('favourite columns, map links, price images, and viewer access', async () => {
  assert.deepEqual(sheets.map(sheet => sheet.name), ['Lịch trình', 'Thành viên', 'Chi phí', 'Khách sạn', 'Di chuyển', 'Xe thuê', 'Check-in', 'Ăn uống'])
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Favourite, checkInMapQuery, fieldText, foodMapQuery, withFoodPrice, splitHours, displayPrice, displayHours } = await server.ssrLoadModule('/src/Favourite.jsx')
    assert.equal(displayPrice('55000'), new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(55000))
    assert.equal(displayPrice('150k'), '150k')
    assert.equal(displayHours('12:00 - 13:00'), '12:00 – 13:00')
    assert.equal(displayHours('Trước bữa trưa'), 'Trước bữa trưa')
    assert.deepEqual(splitHours('12:00 - 13:00'), ['12:00', '13:00'])
    assert.deepEqual(splitHours('24:00 – 13:00'), ['', ''])
    assert.deepEqual(splitHours('Trước bữa trưa'), ['', ''])
    assert.equal(checkInMapQuery(' Langbiang '), 'Langbiang')
    assert.equal(foodMapQuery(food), '321 Hai Bà Trưng')
    assert.equal(foodMapQuery({ ...food, location: '  ' }), 'Tư Béo')
    assert.throws(() => fieldText('', 'Địa điểm', 160, true), /Nhập địa điểm/)
    assert.throws(() => fieldText('x'.repeat(161), 'Phí', 160), /Phí tối đa 160 ký tự/)
    const priced = withFoodPrice(food, { addPhotos: [{ id: 'c' }] })
    assert.equal(priced.priceText, '150k')
    assert.deepEqual(priced.photos.map(photo => photo.id), ['a', 'b', 'c'])
    const removed = withFoodPrice(priced, { removePhotoId: 'a' })
    assert.equal(removed.priceText, '150k')
    assert.deepEqual(removed.photos.map(photo => photo.id), ['b', 'c'])
    const cleared = withFoodPrice(removed, { priceText: '' })
    assert.equal(cleared.priceText, '')
    assert.deepEqual(cleared.photos.map(photo => photo.id), ['b', 'c'])

    const trip = { checkIns: [{ id: 'c', place: 'Langbiang', fee: '50k' }], foodPlaces: [food] }
    const editor = renderToStaticMarkup(React.createElement(Favourite, { trip, editable: true, busy: false, save() {}, modal: { open() {} } }))
    assert.match(editor, /Check-in/)
    assert.match(editor, /Ăn uống/)
    assert.match(editor, /Langbiang/)
    assert.match(editor, /50k/)
    assert.match(editor, /<span class="favourite-fee-plain"><svg class="app-icon/)
    assert.match(editor, /Thêm địa điểm/)
    assert.match(editor, /<article class="favourite-card"/)
    assert.match(editor, /aria-label="Sửa Langbiang"/)
    assert.match(editor, /aria-label="Xóa Langbiang"/)
    assert.doesNotMatch(editor, /<table/)
    assert.match(editor, new RegExp(`href="${mapUrl('Langbiang').replace(/[?]/g, '\\?')}"`))
    assert.match(editor, /aria-label="Bản đồ: Langbiang"/)

    const viewer = renderToStaticMarkup(React.createElement(Favourite, {
      trip: { checkIns: [], foodPlaces: [food] }, initialList: 'food', editable: false, busy: false, save() {}, modal: { open() {} },
    }))
    assert.match(viewer, /Tư Béo/)
    assert.match(viewer, /150k/)
    assert.match(viewer, /10:00/)
    assert.match(viewer, /Chưa ăn/)
    assert.match(viewer, /<article class="favourite-card favourite-food-card"/)
    assert.doesNotMatch(viewer, /<table/)
    assert.match(viewer, /\/a\.png/)
    assert.match(viewer, /\/b\.png/)
    assert.match(viewer, new RegExp(`href="${mapUrl(food.location).replace(/[?]/g, '\\?')}"`))
    assert.doesNotMatch(viewer, /Thêm quán|Xóa ảnh|type="checkbox"|Sửa/)
  } finally { await server.close() }
})

test('favourite search filters the current list and keeps tab counts', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Favourite } = await server.ssrLoadModule('/src/Favourite.jsx')
    const trip = {
      checkIns: [
        { id: 'c1', place: 'Langbiang', location: 'Lạc Dương', fee: '50k' },
        { id: 'c2', place: 'Hồ Xuân Hương', location: 'Đà Lạt', fee: '' },
      ],
      foodPlaces: [food],
    }
    const viewer = renderToStaticMarkup(React.createElement(Favourite, {
      trip, editable: false, busy: false, save() {}, modal: { open() {} }, initialSearch: 'lang',
    }))
    assert.match(viewer, /<label for="[^"]+">Tìm kiếm<\/label>/)
    assert.match(viewer, /type="search"/)
    assert.match(viewer, /autoComplete="off"/i)
    assert.match(viewer, /placeholder="Tìm địa điểm"/)
    assert.doesNotMatch(viewer, /<datalist/)
    assert.doesNotMatch(viewer, /list="/)
    assert.match(viewer, /role="listbox"/)
    assert.match(viewer, /<button type="button"[^>]*>Langbiang<\/button>/)
    assert.match(viewer, /Langbiang/)
    assert.doesNotMatch(viewer, /Hồ Xuân Hương</)
    assert.match(viewer, /Check-in <span>2<\/span>/)
    assert.match(viewer, /Ăn uống <span>1<\/span>/)

    const noMatch = renderToStaticMarkup(React.createElement(Favourite, {
      trip, editable: true, busy: false, save() {}, modal: { open() {} }, initialSearch: 'không có địa điểm',
    }))
    assert.match(noMatch, /Không tìm thấy địa điểm check-in/)
    assert.doesNotMatch(noMatch, /Chưa có địa điểm check-in/)
    assert.match(noMatch, /Thêm địa điểm/)

    const foodList = renderToStaticMarkup(React.createElement(Favourite, {
      trip, initialList: 'food', editable: false, busy: false, save() {}, modal: { open() {} }, initialSearch: 'béo',
    }))
    assert.match(foodList, /Tư Béo/)
    assert.match(foodList, /placeholder="Tìm quán ăn"/)
    assert.match(foodList, /Ăn uống <span>1<\/span>/)

    const foodMiss = renderToStaticMarkup(React.createElement(Favourite, {
      trip, initialList: 'food', editable: false, busy: false, save() {}, modal: { open() {} }, initialSearch: 'langbiang',
    }))
    assert.match(foodMiss, /Không tìm thấy quán ăn uống/)

    const emptyList = renderToStaticMarkup(React.createElement(Favourite, {
      trip: { checkIns: [], foodPlaces: [] }, editable: false, busy: false, save() {}, modal: { open() {} },
    }))
    assert.match(emptyList, /Chưa có địa điểm check-in/)
    assert.doesNotMatch(emptyList, /Không tìm thấy địa điểm check-in/)
    assert.doesNotMatch(emptyList, /<datalist/)
    assert.doesNotMatch(emptyList, /role="listbox"/)
    assert.doesNotMatch(emptyList, /list="/)

    const filledList = renderToStaticMarkup(React.createElement(Favourite, {
      trip, editable: false, busy: false, save() {}, modal: { open() {} },
    }))
    assert.doesNotMatch(filledList, /<datalist/)
    assert.doesNotMatch(filledList, /role="listbox"/)
    assert.doesNotMatch(filledList, /list="/)
  } finally { await server.close() }
})
