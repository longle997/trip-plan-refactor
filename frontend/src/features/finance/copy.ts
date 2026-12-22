const en = {
  heading: 'Trip expenses', description: 'Keep track of group expenses and contributions. All amounts are in Vietnamese dong.',
  expenses: 'Expenses', settlement: 'Settlement', title: 'Title', amount: 'Amount (VND)', date: 'Date', time: 'Time', payer: 'Paid by', split: 'Split',
  notes: 'Notes', activity: 'Itinerary activity', noActivity: 'No linked activity', chooseMember: 'Choose a member',
  all: 'All members', selected: 'Selected members', participants: 'Participants', missingMembers: 'Add trip members before recording expenses or contributions.',
  addExpense: 'Add expense', editExpense: 'Edit expense', deleteExpense: 'Delete expense', saveExpense: 'Save expense',
  receipt: 'Receipt image',
  expenseDescription: 'Record what was paid and who shares the cost.', empty: 'No expenses recorded.', none: '—', undated: 'No date', search: 'Search',
  addContribution: 'Add contribution', editContribution: 'Edit contribution', deleteContribution: 'Delete contribution', saveContribution: 'Save contribution',
  contributionDescription: 'Attribute part of the initial fund or record an additional payment.', contributionHeading: 'Member contributions', emptyContributions: 'No member contributions recorded.',
  member: 'Member', kind: 'Kind', initial: 'Initial fund attribution', additional: 'Additional contribution',
  fund: 'Trip fund', fundCurrent: 'Initial fund', fundNone: 'No initial fund has been set.', totalFund: 'Total fund', spent: 'Spent', currentBalance: 'Current balance',
  createFund: 'Create fund', editFund: 'Edit initial fund', saveFund: 'Save fund', fundDescription: 'Set the initial fund. Record each member’s share as an initial fund attribution.',
  settle: 'Settle up', balances: 'Settlement balances', contributed: 'Contributed', balance: 'Balance',
  settlementExplanation: 'A positive balance means the member should receive money; a negative balance means they owe money.',
  unattributed: 'Initial fund not attributed to members', unallocated: 'Expenses not allocated to members',
  confirmDelete: 'Confirm delete', deleteDescription: 'This cannot be undone.', actions: 'Actions', showTools: 'Expense options',
  invalidAmount: 'Enter a whole amount in VND.', pending: 'Saving…',
}

const vi: typeof en = {
  heading: 'Chi phí chuyến đi', description: 'Ghi lại các khoản chi và đóng góp của nhóm. Mọi khoản tiền được ghi bằng đồng Việt Nam.',
  expenses: 'Khoản chi', settlement: 'Đóng góp & quyết toán', title: 'Nội dung', amount: 'Số tiền (VND)', date: 'Ngày', time: 'Giờ', payer: 'Người thanh toán', split: 'Người tham gia',
  notes: 'Ghi chú', activity: 'Hoạt động lịch trình', noActivity: 'Không liên kết hoạt động', chooseMember: 'Chọn thành viên',
  all: 'Tất cả thành viên', selected: 'Chọn thành viên tham gia', participants: 'Thành viên tham gia', missingMembers: 'Thêm thành viên chuyến đi trước khi ghi khoản chi hoặc đóng góp.',
  addExpense: 'Thêm khoản chi', editExpense: 'Sửa khoản chi', deleteExpense: 'Xóa khoản chi', saveExpense: 'Lưu khoản chi',
  receipt: 'Ảnh hóa đơn',
  expenseDescription: 'Ghi khoản đã trả và chọn thành viên cùng chia chi phí.', empty: 'Chưa có khoản chi.', none: '—', undated: 'Không có ngày', search: 'Tìm kiếm',
  addContribution: 'Thêm đóng góp', editContribution: 'Sửa đóng góp', deleteContribution: 'Xóa đóng góp', saveContribution: 'Lưu đóng góp',
  contributionDescription: 'Phân bổ một phần quỹ ban đầu hoặc ghi thêm khoản đóng góp.', contributionHeading: 'Đóng góp của thành viên', emptyContributions: 'Chưa có đóng góp theo thành viên.',
  member: 'Thành viên', kind: 'Loại đóng góp', initial: 'Phân bổ quỹ ban đầu', additional: 'Đóng góp bổ sung',
  fund: 'Quỹ chuyến đi', fundCurrent: 'Quỹ ban đầu', fundNone: 'Chưa tạo quỹ ban đầu.', totalFund: 'Tổng quỹ', spent: 'Đã chi', currentBalance: 'Số dư hiện tại',
  createFund: 'Tạo quỹ', editFund: 'Sửa quỹ', saveFund: 'Lưu quỹ', fundDescription: 'Đặt quỹ ban đầu. Ghi phần của từng thành viên dưới dạng phân bổ quỹ ban đầu.',
  settle: 'Chia tiền cuối chuyến', balances: 'Số dư quyết toán', contributed: 'Đã góp', balance: 'Số dư',
  settlementExplanation: 'Số dư dương là số tiền thành viên được nhận; số dư âm là số tiền thành viên cần trả.',
  unattributed: 'Quỹ ban đầu chưa phân bổ cho thành viên', unallocated: 'Chi phí chưa phân bổ cho thành viên',
  confirmDelete: 'Xác nhận xóa', deleteDescription: 'Không thể hoàn tác thao tác này.', actions: 'Thao tác', showTools: 'Tùy chọn khoản chi',
  invalidAmount: 'Nhập số tiền nguyên bằng đồng Việt Nam.', pending: 'Đang lưu…',
}

export type FinanceCopy = typeof en
export function financeCopy(language: 'vi' | 'en') { return language === 'vi' ? vi : en }
