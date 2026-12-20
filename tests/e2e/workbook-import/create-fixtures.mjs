import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

const require = createRequire(new URL('../../../frontend/package.json', import.meta.url))
const { default: writeWorkbook } = await import(require.resolve('write-excel-file/node'))
const directory = resolve(process.argv[2] ?? '.')
await mkdir(directory, { recursive: true })

const workbook = [
  ['Lịch trình', ['Ngày số', 'Ngày (YYYY-MM-DD)', 'Buổi (Sáng/Chiều/Tối)', 'Giờ bắt đầu', 'Hoạt động', 'Địa điểm', 'Ghi chú'],
    [1, '2027-01-11', 'Sáng', '08:00', 'Botanical garden', 'North gate', 'Synthetic test'],
    [2, '2027-01-12', 'Chiều', '14:00', 'Tea workshop', 'Community hall', ''],
    [3, '2027-01-13', 'Tối', '19:00', 'Night market', 'South plaza', ''],
    [4, '2027-01-14', 'Sáng', '09:00', 'Lakeside walk', 'West pier', '']],
  ['Thành viên', ['Tên', 'Số điện thoại'], ['Test guide', '0000123456'], ['Test guest', '']],
  ['Chi phí', ['Nội dung', 'Số tiền (VND)', 'Người thanh toán', 'Ngày (YYYY-MM-DD)', 'Ghi chú'],
    ['Museum passes', 45001, 'Test guide', '2027-01-12', 'Two passes']],
  ['Khách sạn', ['Tên', 'Địa điểm', 'Số điện thoại'], ['Demo lodge', 'Sample Road', '0000543210']],
  ['Di chuyển', ['Loại (Máy bay/Ô tô)', 'Giờ khởi hành', 'Giờ đến', 'Điểm đón', 'Số điện thoại', 'Ngày (YYYY-MM-DD)', 'Tên', 'Ngày đến (YYYY-MM-DD)'],
    ['Ô tô', '07:00', '08:00', 'Demo station', '', '2027-01-11', 'Test shuttle', '2027-01-11']],
  ['Xe thuê', ['Tên', 'Số điện thoại', 'Địa điểm', 'Ngày nhận (YYYY-MM-DD)', 'Ngày trả (YYYY-MM-DD)'],
    ['Demo rental', '', 'North plaza', '2027-01-11', '2027-01-14']],
  ['Check-in', ['Tên', 'Địa điểm', 'Giá (VND)'], ['Demo viewpoint', 'Sample trail', 0]],
  ['Ăn uống', ['Tên', 'Địa điểm', 'Giờ mở cửa (HH:MM)', 'Giờ đóng cửa (HH:MM)', 'Giá (VND)', 'Đã ăn (Có/Không)'],
    ['Demo cafe', 'Market square', '09:00', '17:00', 55000, 'Có']],
]
assert.equal(workbook.length, 8)

const files = {
  'four-day.xlsx': workbook,
  'invalid-payer.xlsx': [[...workbook[2].slice(0, 3), ['Invalid expense', 500, 'Unknown payer', '', '']]],
  'food-only.xlsx': [workbook[7]],
  'clear-food.xlsx': [workbook[7].slice(0, 2)],
}
for (const [name, sheets] of Object.entries(files)) {
  await writeWorkbook(sheets.map(([sheet, ...rows]) => ({
    sheet, data: rows.map(row => row.map(value => ({ value }))),
  }))).toFile(resolve(directory, name))
}
