const en = {
  rentalDescription: 'Keep pickup and return details for rentals together.',
  placeSearch: 'Search places',
  foodSearch: 'Search food places',
  placeCount: (count: number) => count + (count === 1 ? ' place' : ' places'),
  foodCount: (count: number) => count + (count === 1 ? ' food spot' : ' food spots'),
  eaten: 'Visited',
  uneaten: 'Not visited',
  tools: 'Section tools',
  actions: 'Actions',
  favoriteCounts: (places: number, food: number) => `Check-in: ${places}. Food: ${food}.`,
}
const vi: typeof en = {
  rentalDescription: 'Lưu thông tin nhận và trả xe thuê.',
  placeSearch: 'Tìm địa điểm',
  foodSearch: 'Tìm quán ăn',
  placeCount: count => `${count} nơi`,
  foodCount: count => `${count} quán`,
  eaten: 'Đã ăn',
  uneaten: 'Chưa ăn',
  tools: 'Tùy chọn của mục',
  actions: 'Thao tác',
  favoriteCounts: (places, food) => `Check-in: ${places}. Ăn uống: ${food}.`,
}
export const sectionCopy = { en, vi }
