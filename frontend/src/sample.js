import { mapUrl, newTrip } from './model.js'

function activity(id, part, name, detail, location, time, note) {
  return { id, part, name, detail, location, time, note, map: mapUrl(location), values: {} }
}

export function sampleTrip() {
  return {
    ...newTrip({ title: 'Tokyo & Kyoto', mode: 'parts', userId: 'demo@tripplan.example' }),
    id: 'sample-trip',
    members: ['member@tripplan.example'],
    days: [
      { id: 'day-1', date: '2026-07-18', activities: [
        activity('a1', 'Morning', 'Đến nơi và nhận phòng', 'Gửi hành lý và nghỉ ngơi', 'Shibuya', '10:30', 'Nhận phòng'),
        activity('a2', 'Afternoon', 'Dạo quanh đền Meiji', 'Đi theo lối mòn trong rừng', 'Harajuku', '14:00', 'Đi thong thả'),
        activity('a3', 'Night', 'Ăn tối ở Omoide', 'Thử các quán yakitori', 'Shinjuku', '19:00', 'Cùng chọn quán'),
      ] },
      { id: 'day-2', date: '2026-07-19', activities: [
        activity('a4', 'Morning', 'Chợ ngoài Tsukiji', 'Ăn sáng khi dạo chợ', 'Chuo', '09:00', ''),
        activity('a5', 'Afternoon', 'Chọn một bảo tàng…', 'Bổ sung ý tưởng khi có', '', '', 'Kế hoạch linh hoạt'),
        activity('a6', 'Night', 'Buổi tối tự do', 'Dành thời gian cho khám phá', '', '', 'Không cần vội'),
      ] },
    ],
    people: [
      { id: 'p1', name: 'Lena Park', phone: '+1 202-555-0101', values: {} },
      { id: 'p2', name: 'Mina Sato', phone: '+1 202-555-0102', values: {} },
      { id: 'p3', name: 'Jules Martin', phone: '+1 202-555-0103', values: {} },
      { id: 'p4', name: 'Sam Rivera', phone: '', values: {} },
    ],
    expenses: [
      { id: 'e1', name: 'Đặt cọc khách sạn', amount: 4500000, payer: 'Lena', date: '2026-07-18', notes: 'Đêm đầu tiên', values: {} },
      { id: 'e2', name: 'Ăn sáng ở chợ', amount: 750000, payer: 'Mina', date: '2026-07-19', notes: 'Một vài quầy ăn', values: {} },
      { id: 'e3', name: 'Vé tàu', amount: 1050000, payer: 'Jules', date: '2026-07-20', notes: 'Đặt chung', values: {} },
    ],
    hotels: [
      { id: 'h1', name: 'Riverside Stay', location: 'Asakusa, Tokyo', phone: '+1 202-555-0111', photos: [] },
      { id: 'h2', name: 'Garden Courtyard Hotel', location: 'Ueno, Tokyo', phone: '+1 202-555-0112', photos: [] },
    ],
    transit: [
      { id: 't1', mode: 'Plane', start: '09:10', date: '2026-07-18', pickup: 'Sân bay Haneda, nhà ga 3', phone: '+1 202-555-0115', values: {} },
      { id: 't2', mode: 'Car', start: '10:30', date: '2026-07-18', pickup: 'Sảnh đến sân bay Haneda', phone: '+1 202-555-0116', values: {} },
    ],
  }
}
