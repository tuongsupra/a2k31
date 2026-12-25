(function () {
  'use strict';

  const STORAGE_KEY = 'a2k31_nghi_loc_3_finance_v1';
  const DEFAULTS = window.A2K31_DEFAULTS;

  let state = null;
  let isSharedMode = false;

  // ---------- Helpers ----------
  function $(id) {
    return document.getElementById(id);
  }

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function formatVND(amount) {
    const n = Number(amount) || 0;
    return n.toLocaleString('vi-VN') + ' ₫';
  }

  function formatNumberInput(val) {
    const digits = String(val || '').replace(/[^\d]/g, '');
    if (!digits) return '';
    return Number(digits).toLocaleString('vi-VN');
  }

  function parseNumberInput(val) {
    const digits = String(val || '').replace(/[^\d]/g, '');
    return digits ? Number(digits) : 0;
  }

  function formatDateVN(isoDate) {
    if (!isoDate) return '—';
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  // UTF-8 safe base64 encode/decode for shareable links
  function encodeSharePayload(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    bytes.forEach((b) => { binary += String.fromCharCode(b); });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeSharePayload(str) {
    let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json);
  }

  // ---------- Persistence ----------
  function loadState() {
    const hash = window.location.hash || '';
    if (hash.startsWith('#share=')) {
      try {
        const decoded = decodeSharePayload(hash.slice(7));
        if (decoded && decoded.config && Array.isArray(decoded.transactions)) {
          isSharedMode = true;
          $('shared-banner').classList.remove('hidden');
          return normalizeState(decoded);
        }
      } catch (err) {
        console.warn('Invalid share hash:', err);
        showToast('Liên kết chia sẻ không hợp lệ, đang mở dữ liệu trên máy.');
      }
    }

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return normalizeState(JSON.parse(raw));
      }
    } catch (err) {
      console.warn('Could not read localStorage:', err);
    }

    const fresh = DEFAULTS.getInitialState();
    saveState(fresh, true);
    return fresh;
  }

  function normalizeState(raw) {
    const fallback = DEFAULTS.getInitialState();
    return {
      version: 1,
      updatedAt: raw.updatedAt || new Date().toISOString(),
      config: Object.assign({}, fallback.config, raw.config || {}),
      members: Array.isArray(raw.members) ? raw.members : [],
      transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
      budget: Array.isArray(raw.budget) ? raw.budget : []
    };
  }

  function saveState(nextState, silent) {
    state = nextState || state;
    state.updatedAt = new Date().toISOString();
    if (!isSharedMode) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (err) {
        console.warn('localStorage write failed:', err);
      }
    }
    if (!silent) renderAll();
  }

  // ---------- Rendering ----------
  function renderHeader() {
    const c = state.config;
    $('display-class-name').textContent = c.className || 'A2K31 - THPT Nghi Lộc 3';
    $('display-event-title').textContent = c.eventTitle || 'Quỹ Họp Lớp A2K31 - Nghi Lộc 3';
    $('display-event-date').textContent = c.eventDate || 'Chưa chốt ngày';
    $('display-event-location').textContent = c.eventLocation || 'Nghi Lộc, Nghệ An';
    $('display-default-fee').textContent = `Mức đóng: ${formatVND(c.defaultFee)}/người`;
    document.title = `${c.eventTitle} | ${c.className}`;

    if (state.updatedAt) {
      const d = new Date(state.updatedAt);
      $('last-updated-label').textContent = `Cập nhật lần cuối: ${d.toLocaleString('vi-VN')}`;
    }
  }

  function renderSummary() {
    let totalIncome = 0;
    let incomeCount = 0;
    let totalExpense = 0;
    let expenseCount = 0;

    state.transactions.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') {
        totalIncome += amt;
        incomeCount++;
      } else {
        totalExpense += amt;
        expenseCount++;
      }
    });

    const balance = totalIncome - totalExpense;
    $('stat-total-income').textContent = formatVND(totalIncome);
    $('stat-income-count').textContent = `${incomeCount} khoản thu`;
    $('stat-total-expense').textContent = formatVND(totalExpense);
    $('stat-expense-count').textContent = `${expenseCount} khoản chi`;

    const balEl = $('stat-balance');
    balEl.textContent = formatVND(balance);
    balEl.classList.remove('text-income', 'text-expense');
    balEl.classList.add(balance >= 0 ? 'text-income' : 'text-expense');
    $('stat-balance-note').textContent = balance >= 0 ? 'Quỹ đang dương' : 'Cảnh báo: Chi vượt thu!';

    const totalMembers = state.members.length;
    const paidMembers = state.members.filter((m) => m.status === 'paid' || m.status === 'sponsor').length;
    const pct = totalMembers > 0 ? Math.round((paidMembers / totalMembers) * 100) : 0;

    $('stat-member-progress').textContent = `${paidMembers}/${totalMembers}`;
    $('stat-progress-bar').style.width = `${pct}%`;
    $('stat-member-sub').textContent = `${pct}% thành viên đã đóng đủ`;
  }

  function populateCategorySelects() {
    const typeRadio = document.querySelector('input[name="txType"]:checked');
    const currentType = typeRadio ? typeRadio.value : 'income';
    const list = currentType === 'income' ? DEFAULTS.INCOME_CATEGORIES : DEFAULTS.EXPENSE_CATEGORIES;

    const txCat = $('tx-category');
    const prevVal = txCat.value;
    txCat.innerHTML = list.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (list.includes(prevVal)) txCat.value = prevVal;

    const filterCat = $('tx-filter-category');
    const prevFilter = filterCat.value;
    const allCats = [...DEFAULTS.INCOME_CATEGORIES, ...DEFAULTS.EXPENSE_CATEGORIES];
    filterCat.innerHTML =
      '<option value="all">Mọi hạng mục</option>' +
      allCats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (allCats.includes(prevFilter)) filterCat.value = prevFilter;

    const budgetCat = $('budget-category');
    budgetCat.innerHTML = DEFAULTS.EXPENSE_CATEGORIES.map(
      (c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`
    ).join('');
  }

  function renderTransactions() {
    const query = ($('tx-search').value || '').trim().toLowerCase();
    const filterType = $('tx-filter-type').value;
    const filterCat = $('tx-filter-category').value;

    const filtered = state.transactions
      .filter((tx) => {
        if (filterType !== 'all' && tx.type !== filterType) return false;
        if (filterCat !== 'all' && tx.category !== filterCat) return false;
        if (query) {
          const hay = `${tx.title} ${tx.person} ${tx.category} ${tx.note} ${tx.method}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));

    const tbody = $('tx-tbody');
    const emptyEl = $('tx-empty');

    if (filtered.length === 0) {
      tbody.innerHTML = '';
      emptyEl.classList.remove('hidden');
    } else {
      emptyEl.classList.add('hidden');
      tbody.innerHTML = filtered
        .map((tx) => {
          const isInc = tx.type === 'income';
          const sign = isInc ? '+' : '−';
          const cls = isInc ? 'text-income' : 'text-expense';
          return `
            <tr>
              <td class="mono-num">${escapeHtml(formatDateVN(tx.date))}</td>
              <td>
                <div class="cell-title">${escapeHtml(tx.title)}</div>
                <div class="cell-meta">
                  <span class="cat-tag">${escapeHtml(tx.category)}</span>
                  <span>${escapeHtml(tx.method || 'Chuyển khoản')}</span>
                  ${tx.note ? `<span>• ${escapeHtml(tx.note)}</span>` : ''}
                </div>
              </td>
              <td>${escapeHtml(tx.person || '—')}</td>
              <td class="col-num mono-num ${cls}" style="font-weight:700;">${sign}${formatVND(tx.amount)}</td>
              <td class="col-actions no-print">
                <div class="row-actions">
                  <button class="btn btn-sm btn-ghost" data-edit-tx="${escapeHtml(tx.id)}" type="button">Sửa</button>
                  <button class="btn btn-sm btn-danger-outline" data-delete-tx="${escapeHtml(tx.id)}" type="button">Xóa</button>
                </div>
              </td>
            </tr>
          `;
        })
        .join('');
    }

    renderExpenseBreakdown();
  }

  function renderExpenseBreakdown() {
    const totals = {};
    let grand = 0;
    state.transactions.forEach((tx) => {
      if (tx.type === 'expense') {
        const amt = Number(tx.amount) || 0;
        totals[tx.category] = (totals[tx.category] || 0) + amt;
        grand += amt;
      }
    });

    $('breakdown-total-label').textContent = `Tổng chi: ${formatVND(grand)}`;
    const container = $('expense-breakdown');

    const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:14px 0;">Chưa có khoản chi nào được ghi nhận.</div>';
      return;
    }

    container.innerHTML = entries
      .map(([cat, amt]) => {
        const pct = grand > 0 ? Math.round((amt / grand) * 100) : 0;
        return `
          <div class="breakdown-item">
            <div class="breakdown-row">
              <span><strong>${escapeHtml(cat)}</strong> <span class="muted-note">(${pct}%)</span></span>
              <span class="mono-num text-expense" style="font-weight:600;">${formatVND(amt)}</span>
            </div>
            <div class="breakdown-bar-bg">
              <div class="breakdown-bar-fill" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function getStatusMeta(status) {
    switch (status) {
      case 'paid': return { label: 'Đã đóng đủ', cls: 'status-paid' };
      case 'partial': return { label: 'Đóng 1 phần', cls: 'status-partial' };
      case 'sponsor': return { label: 'Tài trợ thêm', cls: 'status-sponsor' };
      default: return { label: 'Chưa đóng', cls: 'status-unpaid' };
    }
  }

  function renderMembers() {
    const query = ($('member-search').value || '').trim().toLowerCase();
    const filterStatus = $('member-filter-status').value;

    const filtered = state.members.filter((m) => {
      if (filterStatus !== 'all' && m.status !== filterStatus) return false;
      if (query) {
        const hay = `${m.name} ${m.note}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const tbody = $('members-tbody');
    const emptyEl = $('members-empty');

    if (filtered.length === 0) {
      tbody.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    tbody.innerHTML = filtered
      .map((m, idx) => {
        const st = getStatusMeta(m.status);
        const canQuickPay = m.status === 'unpaid' || m.status === 'partial';
        return `
          <tr>
            <td class="col-idx mono-num">${idx + 1}</td>
            <td>
              <div class="cell-title">${escapeHtml(m.name)}</div>
              ${m.note ? `<div class="cell-meta">${escapeHtml(m.note)}</div>` : ''}
            </td>
            <td>${Number(m.attendees) || 0} người</td>
            <td><span class="status-badge ${st.cls}">${st.label}</span></td>
            <td class="col-num mono-num">${formatVND(m.expected)}</td>
            <td class="col-num mono-num ${m.paid > 0 ? 'text-income' : ''}" style="font-weight:700;">${formatVND(m.paid)}</td>
            <td class="col-actions no-print">
              <div class="row-actions">
                ${canQuickPay ? `<button class="btn btn-sm btn-primary" data-quick-pay="${escapeHtml(m.id)}" type="button">Xác nhận đóng</button>` : ''}
                <button class="btn btn-sm btn-ghost" data-edit-member="${escapeHtml(m.id)}" type="button">Sửa</button>
                <button class="btn btn-sm btn-danger-outline" data-delete-member="${escapeHtml(m.id)}" type="button">Xóa</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function renderBudget() {
    const actualByCat = {};
    state.transactions.forEach((tx) => {
      if (tx.type === 'expense') {
        actualByCat[tx.category] = (actualByCat[tx.category] || 0) + (Number(tx.amount) || 0);
      }
    });

    let totalPlanned = 0;
    let totalActual = 0;

    const tbody = $('budget-tbody');
    tbody.innerHTML = state.budget
      .map((item) => {
        const planned = Number(item.planned) || 0;
        const actual = actualByCat[item.category] || 0;
        const diff = planned - actual;
        totalPlanned += planned;
        totalActual += actual;

        const diffClass = diff >= 0 ? 'text-income' : 'text-expense';
        const diffLabel = diff >= 0 ? `Còn ${formatVND(diff)}` : `Vượt ${formatVND(Math.abs(diff))}`;

        return `
          <tr>
            <td><strong>${escapeHtml(item.category)}</strong></td>
            <td>${escapeHtml(item.note || '—')}</td>
            <td class="col-num mono-num">${formatVND(planned)}</td>
            <td class="col-num mono-num text-expense">${formatVND(actual)}</td>
            <td class="col-num mono-num ${diffClass}" style="font-weight:700;">${diffLabel}</td>
            <td class="col-actions no-print">
              <div class="row-actions">
                <button class="btn btn-sm btn-ghost" data-edit-budget="${escapeHtml(item.id)}" type="button">Sửa</button>
                <button class="btn btn-sm btn-danger-outline" data-delete-budget="${escapeHtml(item.id)}" type="button">Xóa</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    // Include any actual expenses outside planned categories in grand actual
    let allExpenses = 0;
    state.transactions.forEach((tx) => {
      if (tx.type === 'expense') allExpenses += Number(tx.amount) || 0;
    });

    const expectedIncome = state.members.reduce(
      (sum, m) => sum + Math.max(Number(m.expected) || 0, Number(m.paid) || 0),
      0
    );

    $('budget-total-planned').textContent = formatVND(totalPlanned);
    $('budget-total-actual').textContent = formatVND(allExpenses);
    const grandDiff = totalPlanned - allExpenses;
    const diffEl = $('budget-total-diff');
    diffEl.textContent = (grandDiff >= 0 ? '+' : '−') + formatVND(Math.abs(grandDiff));
    diffEl.classList.remove('text-income', 'text-expense');
    diffEl.classList.add(grandDiff >= 0 ? 'text-income' : 'text-expense');
    $('budget-expected-income').textContent = formatVND(expectedIncome);
  }

  function renderSettingsForm() {
    const c = state.config;
    $('cfg-class-name').value = c.className || '';
    $('cfg-event-title').value = c.eventTitle || '';
    $('cfg-event-date').value = c.eventDate || '';
    $('cfg-event-location').value = c.eventLocation || '';
    $('cfg-default-fee').value = formatNumberInput(c.defaultFee || 500000);
    $('cfg-bank-id').value = c.bankId || 'VCB';
    $('cfg-bank-account').value = c.bankAccount || '';
    $('cfg-account-name').value = c.accountName || '';
    $('cfg-transfer-memo').value = c.transferMemo || '';
  }

  function renderAll() {
    renderHeader();
    renderSummary();
    populateCategorySelects();
    renderTransactions();
    renderMembers();
    renderBudget();
    renderSettingsForm();
  }

  // ---------- Actions ----------
  function resetTxForm() {
    $('tx-id').value = '';
    $('tx-form-heading').textContent = 'Ghi nhận khoản Thu / Chi';
    $('btn-submit-tx').textContent = 'Lưu giao dịch';
    $('btn-cancel-edit-tx').classList.add('hidden');
    $('tx-amount').value = '';
    $('tx-title').value = '';
    $('tx-person').value = '';
    $('tx-note').value = '';
    $('tx-date').value = new Date().toISOString().slice(0, 10);
  }

  function openQrModal() {
    const c = state.config;
    const bankName = DEFAULTS.BANK_NAMES[c.bankId] || c.bankId || 'Chưa cấu hình';
    $('qr-bank-name').textContent = bankName;
    $('qr-account-no').textContent = c.bankAccount || 'Chưa nhập số tài khoản';
    $('qr-account-owner').textContent = c.accountName || '—';
    $('qr-amount-text').textContent = formatVND(c.defaultFee);
    $('qr-memo-text').textContent = c.transferMemo || 'HoTen A2K31 hop lop';

    const wrap = $('qr-preview-wrap');
    if (c.bankAccount && c.bankAccount.trim()) {
      const acc = encodeURIComponent(c.bankAccount.trim());
      const amount = Number(c.defaultFee) || 0;
      const addInfo = encodeURIComponent(c.transferMemo || 'A2K31 hop lop');
      const accName = encodeURIComponent(c.accountName || '');
      const qrUrl = `https://img.vietqr.io/image/${encodeURIComponent(c.bankId)}-${acc}-compact2.png?amount=${amount}&addInfo=${addInfo}&accountName=${accName}`;
      wrap.innerHTML = `<img src="${qrUrl}" alt="Mã VietQR chuyển khoản quỹ lớp A2K31" loading="lazy" />`;
    } else {
      wrap.innerHTML = `
        <div>
          <strong>Chưa có số tài khoản thủ quỹ</strong>
          <p style="margin:6px 0 0;">Bấm "Cập nhật STK" bên dưới để nhập ngân hàng và số tài khoản, mã VietQR sẽ tự động hiển thị tại đây.</p>
        </div>
      `;
    }

    $('modal-qr').showModal();
  }

  async function copyShareLink() {
    try {
      const encoded = encodeSharePayload(state);
      const url = `${window.location.origin}${window.location.pathname}#share=${encoded}`;
      await navigator.clipboard.writeText(url);
      showToast('Đã sao chép link chia sẻ! Gửi vào nhóm lớp để mọi người cùng xem.');
    } catch (err) {
      const encoded = encodeSharePayload(state);
      const url = `${window.location.origin}${window.location.pathname}#share=${encoded}`;
      window.prompt('Sao chép đường link chia sẻ bên dưới:', url);
    }
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 100);
  }

  function csvCell(val) {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  }

  function exportTransactionsCSV() {
    const headers = ['Ngày', 'Loại', 'Hạng mục', 'Nội dung', 'Người thực hiện', 'Hình thức', 'Số tiền (VNĐ)', 'Ghi chú'];
    const rows = state.transactions.map((tx) => [
      formatDateVN(tx.date),
      tx.type === 'income' ? 'Thu' : 'Chi',
      tx.category,
      tx.title,
      tx.person,
      tx.method,
      tx.type === 'income' ? tx.amount : -tx.amount,
      tx.note
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
    downloadFile('A2K31-so-thu-chi.csv', csv, 'text/csv;charset=utf-8');
    showToast('Đã xuất file A2K31-so-thu-chi.csv');
  }

  function exportMembersCSV() {
    const headers = ['STT', 'Họ và tên', 'Số người tham dự', 'Trạng thái', 'Mức đóng (VNĐ)', 'Đã đóng (VNĐ)', 'Ghi chú'];
    const rows = state.members.map((m, i) => [
      i + 1,
      m.name,
      m.attendees,
      getStatusMeta(m.status).label,
      m.expected,
      m.paid,
      m.note
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
    downloadFile('A2K31-danh-sach-dong-quy.csv', csv, 'text/csv;charset=utf-8');
    showToast('Đã xuất file A2K31-danh-sach-dong-quy.csv');
  }

  // ---------- Event Listeners ----------
  function bindEvents() {
    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tab;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${target}`));
      });
    });

    // Numeric input formatting
    ['tx-amount', 'cfg-default-fee', 'member-expected', 'member-paid', 'budget-planned'].forEach((id) => {
      $(id).addEventListener('input', (e) => {
        e.target.value = formatNumberInput(e.target.value);
      });
    });

    // Transaction type radio -> update categories
    document.querySelectorAll('input[name="txType"]').forEach((r) => {
      r.addEventListener('change', populateCategorySelects);
    });

    // Submit transaction
    $('tx-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const amount = parseNumberInput($('tx-amount').value);
      if (amount <= 0) {
        showToast('Vui lòng nhập số tiền lớn hơn 0.');
        $('tx-amount').focus();
        return;
      }

      const id = $('tx-id').value;
      const type = document.querySelector('input[name="txType"]:checked').value;
      const payload = {
        id: id || uid('tx'),
        type,
        amount,
        title: $('tx-title').value.trim(),
        category: $('tx-category').value,
        date: $('tx-date').value || new Date().toISOString().slice(0, 10),
        person: $('tx-person').value.trim(),
        method: $('tx-method').value,
        note: $('tx-note').value.trim()
      };

      if (id) {
        const idx = state.transactions.findIndex((t) => t.id === id);
        if (idx !== -1) state.transactions[idx] = payload;
        showToast('Đã cập nhật giao dịch.');
      } else {
        state.transactions.unshift(payload);
        showToast(type === 'income' ? 'Đã ghi nhận khoản Thu.' : 'Đã ghi nhận khoản Chi.');
      }

      resetTxForm();
      saveState();
    });

    $('btn-cancel-edit-tx').addEventListener('click', resetTxForm);

    // Transaction filters
    $('tx-search').addEventListener('input', renderTransactions);
    $('tx-filter-type').addEventListener('change', renderTransactions);
    $('tx-filter-category').addEventListener('change', renderTransactions);

    // Transaction table row actions
    $('tx-tbody').addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-edit-tx]');
      if (editBtn) {
        const tx = state.transactions.find((t) => t.id === editBtn.dataset.editTx);
        if (!tx) return;
        $('tx-id').value = tx.id;
        document.querySelector(`input[name="txType"][value="${tx.type}"]`).checked = true;
        populateCategorySelects();
        $('tx-amount').value = formatNumberInput(tx.amount);
        $('tx-title').value = tx.title;
        $('tx-category').value = tx.category;
        $('tx-date').value = tx.date;
        $('tx-person').value = tx.person || '';
        $('tx-method').value = tx.method || 'Chuyển khoản';
        $('tx-note').value = tx.note || '';
        $('tx-form-heading').textContent = 'Chỉnh sửa giao dịch';
        $('btn-submit-tx').textContent = 'Cập nhật';
        $('btn-cancel-edit-tx').classList.remove('hidden');
        $('tx-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }

      const delBtn = e.target.closest('[data-delete-tx]');
      if (delBtn) {
        const id = delBtn.dataset.deleteTx;
        if (!window.confirm('Bạn có chắc muốn xóa giao dịch này khỏi sổ thu chi?')) return;
        state.transactions = state.transactions.filter((t) => t.id !== id);
        if ($('tx-id').value === id) resetTxForm();
        saveState();
        showToast('Đã xóa giao dịch.');
      }
    });

    // Member filters & buttons
    $('member-search').addEventListener('input', renderMembers);
    $('member-filter-status').addEventListener('change', renderMembers);

    $('btn-open-add-member').addEventListener('click', () => {
      $('member-modal-title').textContent = 'Thêm thành viên lớp';
      $('member-id').value = '';
      $('member-name').value = '';
      $('member-attendees').value = 1;
      $('member-status').value = 'unpaid';
      $('member-expected').value = formatNumberInput(state.config.defaultFee);
      $('member-paid').value = '0';
      $('member-note').value = '';
      $('modal-member').showModal();
    });

    $('member-status').addEventListener('change', (e) => {
      const exp = parseNumberInput($('member-expected').value) || state.config.defaultFee;
      if (e.target.value === 'paid' && parseNumberInput($('member-paid').value) === 0) {
        $('member-paid').value = formatNumberInput(exp);
      } else if (e.target.value === 'unpaid') {
        $('member-paid').value = '0';
      }
    });

    $('member-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = $('member-id').value;
      const expected = parseNumberInput($('member-expected').value) || state.config.defaultFee;
      let paid = parseNumberInput($('member-paid').value);
      const status = $('member-status').value;
      if (status === 'paid' && paid === 0) paid = expected;

      const payload = {
        id: id || uid('mem'),
        name: $('member-name').value.trim(),
        attendees: Number($('member-attendees').value) || 0,
        status,
        expected,
        paid,
        note: $('member-note').value.trim()
      };

      if (id) {
        const idx = state.members.findIndex((m) => m.id === id);
        if (idx !== -1) state.members[idx] = payload;
        showToast('Đã cập nhật thông tin thành viên.');
      } else {
        state.members.push(payload);
        showToast('Đã thêm thành viên vào danh sách.');
      }

      $('modal-member').close();
      saveState();
    });

    $('btn-open-bulk-member').addEventListener('click', () => {
      $('bulk-member-names').value = '';
      $('modal-bulk-member').showModal();
    });

    $('bulk-member-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const lines = $('bulk-member-names').value
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      if (lines.length === 0) {
        showToast('Vui lòng nhập ít nhất 1 tên.');
        return;
      }
      lines.forEach((name) => {
        state.members.push({
          id: uid('mem'),
          name,
          attendees: 1,
          status: 'unpaid',
          expected: state.config.defaultFee,
          paid: 0,
          note: ''
        });
      });
      $('modal-bulk-member').close();
      saveState();
      showToast(`Đã thêm ${lines.length} thành viên vào danh sách.`);
    });

    $('members-tbody').addEventListener('click', (e) => {
      const quickPayBtn = e.target.closest('[data-quick-pay]');
      if (quickPayBtn) {
        const m = state.members.find((x) => x.id === quickPayBtn.dataset.quickPay);
        if (!m) return;
        const remaining = Math.max(0, (Number(m.expected) || state.config.defaultFee) - (Number(m.paid) || 0));
        const payAmt = remaining > 0 ? remaining : state.config.defaultFee;
        m.paid = (Number(m.paid) || 0) + payAmt;
        m.status = m.paid > m.expected ? 'sponsor' : 'paid';

        if ($('sync-member-to-tx').checked) {
          state.transactions.unshift({
            id: uid('tx'),
            type: 'income',
            amount: payAmt,
            title: `${m.name} đóng quỹ họp lớp`,
            category: 'Đóng quỹ họp lớp',
            date: new Date().toISOString().slice(0, 10),
            person: m.name,
            method: 'Chuyển khoản',
            note: m.note || 'Xác nhận từ danh sách lớp'
          });
        }
        saveState();
        showToast(`Đã xác nhận ${m.name} đóng ${formatVND(payAmt)}.`);
        return;
      }

      const editBtn = e.target.closest('[data-edit-member]');
      if (editBtn) {
        const m = state.members.find((x) => x.id === editBtn.dataset.editMember);
        if (!m) return;
        $('member-modal-title').textContent = 'Cập nhật thành viên';
        $('member-id').value = m.id;
        $('member-name').value = m.name;
        $('member-attendees').value = m.attendees;
        $('member-status').value = m.status;
        $('member-expected').value = formatNumberInput(m.expected);
        $('member-paid').value = formatNumberInput(m.paid);
        $('member-note').value = m.note || '';
        $('modal-member').showModal();
        return;
      }

      const delBtn = e.target.closest('[data-delete-member]');
      if (delBtn) {
        if (!window.confirm('Xóa thành viên này khỏi danh sách?')) return;
        state.members = state.members.filter((x) => x.id !== delBtn.dataset.deleteMember);
        saveState();
        showToast('Đã xóa thành viên.');
      }
    });

    // Budget actions
    $('btn-add-budget').addEventListener('click', () => {
      $('budget-modal-title').textContent = 'Thêm hạng mục dự toán';
      $('budget-id').value = '';
      $('budget-planned').value = '';
      $('budget-note').value = '';
      $('modal-budget').showModal();
    });

    $('budget-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = $('budget-id').value;
      const planned = parseNumberInput($('budget-planned').value);
      const payload = {
        id: id || uid('bdg'),
        category: $('budget-category').value,
        planned,
        note: $('budget-note').value.trim()
      };
      if (id) {
        const idx = state.budget.findIndex((b) => b.id === id);
        if (idx !== -1) state.budget[idx] = payload;
        showToast('Đã cập nhật dự toán.');
      } else {
        state.budget.push(payload);
        showToast('Đã thêm hạng mục dự toán.');
      }
      $('modal-budget').close();
      saveState();
    });

    $('budget-tbody').addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-edit-budget]');
      if (editBtn) {
        const b = state.budget.find((x) => x.id === editBtn.dataset.editBudget);
        if (!b) return;
        $('budget-modal-title').textContent = 'Sửa hạng mục dự toán';
        $('budget-id').value = b.id;
        $('budget-category').value = b.category;
        $('budget-planned').value = formatNumberInput(b.planned);
        $('budget-note').value = b.note || '';
        $('modal-budget').showModal();
        return;
      }

      const delBtn = e.target.closest('[data-delete-budget]');
      if (delBtn) {
        if (!window.confirm('Xóa hạng mục dự toán này?')) return;
        state.budget = state.budget.filter((x) => x.id !== delBtn.dataset.deleteBudget);
        saveState();
        showToast('Đã xóa hạng mục dự toán.');
      }
    });

    // Settings form
    $('settings-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.config = {
        className: $('cfg-class-name').value.trim() || 'A2K31 - THPT Nghi Lộc 3',
        eventTitle: $('cfg-event-title').value.trim() || 'Kế Hoạch Thu / Chi Họp Lớp A2K31',
        eventDate: $('cfg-event-date').value.trim(),
        eventLocation: $('cfg-event-location').value.trim(),
        defaultFee: parseNumberInput($('cfg-default-fee').value) || 500000,
        bankId: $('cfg-bank-id').value,
        bankAccount: $('cfg-bank-account').value.trim(),
        accountName: $('cfg-account-name').value.trim(),
        transferMemo: $('cfg-transfer-memo').value.trim()
      };
      saveState();
      showToast('Đã lưu cấu hình kế hoạch họp lớp.');
    });

    // Header & Backup buttons
    $('btn-open-qr').addEventListener('click', openQrModal);
    $('btn-share-link').addEventListener('click', copyShareLink);
    $('btn-share-link-2').addEventListener('click', copyShareLink);
    $('btn-print-report').addEventListener('click', () => window.print());

    $('btn-copy-stk').addEventListener('click', async () => {
      const stk = state.config.bankAccount;
      if (!stk) {
        showToast('Chưa nhập số tài khoản thủ quỹ.');
        return;
      }
      try {
        await navigator.clipboard.writeText(stk);
        showToast(`Đã sao chép STK: ${stk}`);
      } catch {
        window.prompt('Số tài khoản:', stk);
      }
    });

    $('btn-edit-bank-from-qr').addEventListener('click', () => {
      $('modal-qr').close();
      $('tab-btn-settings').click();
      $('cfg-bank-account').focus();
    });

    $('btn-export-tx-csv').addEventListener('click', exportTransactionsCSV);
    $('btn-export-members-csv').addEventListener('click', exportMembersCSV);

    $('btn-export-json').addEventListener('click', () => {
      downloadFile('A2K31-hop-lop-backup.json', JSON.stringify(state, null, 2), 'application/json');
      showToast('Đã tải file sao lưu JSON.');
    });

    $('input-import-json').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          state = normalizeState(parsed);
          isSharedMode = false;
          $('shared-banner').classList.add('hidden');
          history.replaceState(null, '', window.location.pathname);
          saveState();
          showToast('Đã nhập dữ liệu từ file JSON thành công!');
        } catch {
          showToast('File JSON không hợp lệ.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    $('btn-clear-all').addEventListener('click', () => {
      if (!window.confirm('Xóa toàn bộ giao dịch và danh sách thành viên để bắt đầu nhập mới cho lớp A2K31?')) return;
      state.transactions = [];
      state.members = [];
      saveState();
      showToast('Đã xóa trắng giao dịch và danh sách thành viên.');
    });

    $('btn-reset-demo').addEventListener('click', () => {
      if (!window.confirm('Khôi phục lại bộ dữ liệu mẫu minh họa? Dữ liệu hiện tại sẽ bị thay thế.')) return;
      state = DEFAULTS.getInitialState();
      saveState();
      showToast('Đã nạp lại dữ liệu mẫu A2K31.');
    });

    // Shared mode buttons
    $('btn-import-shared').addEventListener('click', () => {
      isSharedMode = false;
      $('shared-banner').classList.add('hidden');
      history.replaceState(null, '', window.location.pathname);
      saveState();
      showToast('Đã lưu bản sao kê này vào máy của bạn.');
    });

    $('btn-exit-shared').addEventListener('click', () => {
      isSharedMode = false;
      $('shared-banner').classList.add('hidden');
      history.replaceState(null, '', window.location.pathname);
      state = loadState();
      renderAll();
      showToast('Đã quay về dữ liệu trên máy của bạn.');
    });

    // Close modals
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dlg = $(btn.dataset.closeModal);
        if (dlg) dlg.close();
      });
    });

    document.querySelectorAll('dialog.modal').forEach((dlg) => {
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) dlg.close();
      });
    });
  }

  // ---------- Init ----------
  state = loadState();
  $('tx-date').value = new Date().toISOString().slice(0, 10);
  bindEvents();
  renderAll();
})();
