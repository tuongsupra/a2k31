window.A2K31_DEFAULTS = {
  DEFAULT_PIN: 'a2k31',
  INCOME_CATEGORIES: [
    'Đóng quỹ họp lớp',
    'Tài trợ / Ủng hộ',
    'Tồn quỹ kỳ trước',
    'Thu khác'
  ],
  EXPENSE_CATEGORIES: [
    'Đặt tiệc / Nhà hàng',
    'Quà tặng thầy cô',
    'Backdrop / Hoa / In ấn',
    'Âm thanh / Chụp ảnh / MC',
    'Nước uống / Bánh kẹo',
    'Thăm hỏi / Tri ân',
    'Chi phát sinh / Khác'
  ],
  BANK_NAMES: {
    VCB: 'Vietcombank',
    TCB: 'Techcombank',
    MB: 'MB Bank',
    BIDV: 'BIDV',
    ICB: 'VietinBank',
    ACB: 'ACB',
    VPB: 'VPBank',
    TPB: 'TPBank',
    AGRIBANK: 'Agribank',
    STB: 'Sacombank',
    VIB: 'VIB',
    HDB: 'HDBank',
    OCB: 'OCB',
    MSB: 'MSB'
  },
  getInitialState: function () {
    const today = new Date().toISOString().slice(0, 10);
    return {
      version: 2,
      updatedAt: new Date().toISOString(),
      config: {
        className: 'A2K31 - THPT Nghi Lộc 3',
        eventTitle: 'Kế Hoạch Thu / Chi Họp Lớp A2K31',
        eventDate: 'Dự kiến: Mùa hè 2026',
        eventLocation: 'Nghi Lộc, Nghệ An',
        defaultFee: 500000,
        bankId: 'VCB',
        bankAccount: '',
        accountName: 'THU QUY A2K31 NGHI LOC 3',
        transferMemo: 'HoTen A2K31 hop lop',
        adminPin: 'a2k31'
      },
      members: [
        { id: 'm1', name: 'Nguyễn Văn Hùng', attendees: 1, status: 'paid', expected: 500000, paid: 500000, note: 'Ban liên lạc' },
        { id: 'm2', name: 'Trần Thị Thu Hà', attendees: 1, status: 'paid', expected: 500000, paid: 500000, note: 'Thủ quỹ' },
        { id: 'm3', name: 'Lê Minh Quân', attendees: 2, status: 'sponsor', expected: 500000, paid: 1500000, note: 'Đi cùng vợ + ủng hộ thêm 1 triệu' },
        { id: 'm4', name: 'Phạm Thị Ngọc Ánh', attendees: 1, status: 'paid', expected: 500000, paid: 500000, note: '' },
        { id: 'm5', name: 'Hoàng Đình Nam', attendees: 1, status: 'paid', expected: 500000, paid: 500000, note: '' },
        { id: 'm6', name: 'Võ Thị Mai Phương', attendees: 1, status: 'partial', expected: 500000, paid: 300000, note: 'Đóng trước 300k' },
        { id: 'm7', name: 'Đặng Quốc Bảo', attendees: 1, status: 'unpaid', expected: 500000, paid: 0, note: 'Sẽ đóng cuối tuần' },
        { id: 'm8', name: 'Nguyễn Thị Lan Hương', attendees: 1, status: 'unpaid', expected: 500000, paid: 0, note: '' }
      ],
      transactions: [
        {
          id: 't1',
          type: 'income',
          amount: 1200000,
          title: 'Chuyển tồn quỹ lớp từ đợt họp trước',
          category: 'Tồn quỹ kỳ trước',
          date: today,
          person: 'Trần Thị Thu Hà',
          method: 'Chuyển khoản',
          note: 'Quỹ cũ bàn giao'
        },
        {
          id: 't2',
          type: 'income',
          amount: 500000,
          title: 'Nguyễn Văn Hùng đóng quỹ họp lớp',
          category: 'Đóng quỹ họp lớp',
          date: today,
          person: 'Nguyễn Văn Hùng',
          method: 'Chuyển khoản',
          note: ''
        },
        {
          id: 't3',
          type: 'income',
          amount: 500000,
          title: 'Trần Thị Thu Hà đóng quỹ họp lớp',
          category: 'Đóng quỹ họp lớp',
          date: today,
          person: 'Trần Thị Thu Hà',
          method: 'Tiền mặt',
          note: ''
        },
        {
          id: 't4',
          type: 'income',
          amount: 1500000,
          title: 'Lê Minh Quân đóng quỹ & tài trợ thêm',
          category: 'Tài trợ / Ủng hộ',
          date: today,
          person: 'Lê Minh Quân',
          method: 'Chuyển khoản',
          note: '500k quỹ + 1.000k tài trợ'
        },
        {
          id: 't5',
          type: 'income',
          amount: 500000,
          title: 'Phạm Thị Ngọc Ánh đóng quỹ họp lớp',
          category: 'Đóng quỹ họp lớp',
          date: today,
          person: 'Phạm Thị Ngọc Ánh',
          method: 'Chuyển khoản',
          note: ''
        },
        {
          id: 't6',
          type: 'income',
          amount: 500000,
          title: 'Hoàng Đình Nam đóng quỹ họp lớp',
          category: 'Đóng quỹ họp lớp',
          date: today,
          person: 'Hoàng Đình Nam',
          method: 'Chuyển khoản',
          note: ''
        },
        {
          id: 't7',
          type: 'income',
          amount: 300000,
          title: 'Võ Thị Mai Phương đóng quỹ đợt 1',
          category: 'Đóng quỹ họp lớp',
          date: today,
          person: 'Võ Thị Mai Phương',
          method: 'Chuyển khoản',
          note: 'Còn 200k đóng hôm họp'
        },
        {
          id: 't8',
          type: 'expense',
          amount: 1500000,
          title: 'Đặt cọc nhà hàng tổ chức tiệc họp lớp',
          category: 'Đặt tiệc / Nhà hàng',
          date: today,
          person: 'Nguyễn Văn Hùng',
          method: 'Chuyển khoản',
          note: 'Đã có phiếu thu cọc'
        },
        {
          id: 't9',
          type: 'expense',
          amount: 650000,
          title: 'In phông nền (backdrop) & hoa tặng thầy cô',
          category: 'Backdrop / Hoa / In ấn',
          date: today,
          person: 'Trần Thị Thu Hà',
          method: 'Tiền mặt',
          note: 'Kích thước 3m x 2m'
        }
      ],
      budget: [
        { id: 'b1', category: 'Đặt tiệc / Nhà hàng', planned: 10000000, note: 'Dự kiến 5 mâm × 2.000.000 đ' },
        { id: 'b2', category: 'Quà tặng thầy cô', planned: 2000000, note: 'Quà lưu niệm & hoa tri ân thầy cô chủ nhiệm' },
        { id: 'b3', category: 'Backdrop / Hoa / In ấn', planned: 1000000, note: 'Phông nền check-in, bảng tên lớp A2K31' },
        { id: 'b4', category: 'Âm thanh / Chụp ảnh / MC', planned: 1500000, note: 'Thuê loa kéo / chụp ảnh kỷ niệm' },
        { id: 'b5', category: 'Nước uống / Bánh kẹo', planned: 800000, note: 'Trà, nước suối, hoa quả đầu giờ' },
        { id: 'b6', category: 'Chi phát sinh / Khác', planned: 1000000, note: 'Khoản dự phòng cho các phát sinh nhỏ' }
      ]
    };
  }
};
