const en = {
  description: 'Choose activities, hotels, and transport for the trip together.', empty: 'No polls yet.',
  activity: 'Activity', hotel: 'Hotel', transit: 'Transport', rentalVehicles: 'Rentals',
  add: 'Add poll', edit: 'Edit poll', editShort: 'Edit', remove: 'Delete poll', removeShort: 'Delete',
  expand: 'Expand poll', collapse: 'Collapse poll', completed: 'Completed',
  title: 'Poll title', category: 'Category', options: 'Options (one per line)',
  create: 'Create poll', save: 'Save poll', lock: 'Category and options cannot change after the first ballot.',
  invalidTitle: 'Enter a poll title of up to 120 characters.',
  invalidOptions: 'Enter 2 to 100 distinct options, up to 120 characters each.',
  useOption: 'Use option',
  results: 'Poll results', members: 'Poll members', emptyMembers: 'No eligible members.',
  yourChoice: 'Your choice', leading: 'Leading', voted: 'members voted', notVoted: 'Not voted',
  votes: 'votes', vote: 'Vote', ballotChoice: 'Choice', choose: 'Choose an option', next: 'Continue', chooseAgain: 'Choose again',
  voteAs: 'Voting as', confirmVote: 'Confirm vote', voteDescription: 'Review your choice before submitting. Only the trip owner can reset your ballot.',
  owner: 'Owner', editor: 'Editor', reset: 'Reset ballot', confirmReset: 'Confirm reset',
  resetDescription: 'Members who still have access can vote again after their ballot is reset.',
  confirmDelete: 'Confirm delete', deleteDescription: 'This permanently deletes the poll and its ballots.',
}

const vi: typeof en = {
  description: 'Cùng chọn hoạt động, khách sạn và phương tiện cho chuyến đi.', empty: 'Chưa có bình chọn nào.',
  activity: 'Hoạt động', hotel: 'Khách sạn', transit: 'Phương tiện', rentalVehicles: 'Xe thuê',
  add: 'Thêm bình chọn', edit: 'Sửa bình chọn', editShort: 'Sửa', remove: 'Xóa bình chọn', removeShort: 'Xóa',
  expand: 'Mở rộng bình chọn', collapse: 'Thu gọn bình chọn', completed: 'Hoàn tất',
  title: 'Tên bình chọn', category: 'Loại bình chọn', options: 'Các lựa chọn (mỗi dòng một lựa chọn)',
  create: 'Tạo bình chọn', save: 'Lưu bình chọn', lock: 'Không thể thay đổi loại và lựa chọn sau khi có phiếu.',
  invalidTitle: 'Nhập tên bình chọn tối đa 120 ký tự.',
  invalidOptions: 'Nhập từ 2 đến 100 lựa chọn khác nhau, tối đa 120 ký tự mỗi lựa chọn.',
  useOption: 'Dùng lựa chọn',
  results: 'Kết quả bình chọn', members: 'Thành viên bình chọn', emptyMembers: 'Không có thành viên đủ điều kiện.',
  yourChoice: 'Lựa chọn của bạn', leading: 'Dẫn đầu', voted: 'thành viên đã bình chọn', notVoted: 'Chưa bình chọn',
  votes: 'phiếu', vote: 'Bình chọn', ballotChoice: 'Lựa chọn', choose: 'Chọn một lựa chọn', next: 'Tiếp tục', chooseAgain: 'Chọn lại',
  voteAs: 'Bình chọn với tư cách', confirmVote: 'Xác nhận bình chọn', voteDescription: 'Kiểm tra lựa chọn trước khi gửi. Chỉ chủ chuyến đi mới có thể đặt lại phiếu của bạn.',
  owner: 'Chủ chuyến đi', editor: 'Người chỉnh sửa', reset: 'Đặt lại phiếu', confirmReset: 'Xác nhận đặt lại',
  resetDescription: 'Thành viên vẫn còn quyền truy cập có thể bình chọn lại sau khi phiếu được đặt lại.',
  confirmDelete: 'Xác nhận xóa', deleteDescription: 'Thao tác này xóa vĩnh viễn bình chọn và các phiếu.',
}

export type PollCopy = typeof en
export function pollCopy(language: 'en' | 'vi'): PollCopy { return language === 'vi' ? vi : en }
