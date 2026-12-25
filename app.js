(function () {
  'use strict';

  const STORAGE_KEY = 'a2k31_nghi_loc_3_finance_v1';
  const AUTH_KEY = 'a2k31_auth_session_v1';
  const DEFAULTS = window.A2K31_DEFAULTS;

  let state = null;
  let isSharedMode = false;
  let currentTxTypeFilter = 'all';
  let authSession = { isAdmin: false, name: '' };

  // ---------- Helpers ----------
  function $(id) {
    return document.getElementById(id);
  }

  function openModal(id) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(id) {
    const el = typeof id === 'string' ? $(id) : id;
    if (!el) return;
    el.classList.add('hidden');
    const anyOpen = document.querySelector('.modal-overlay:not(.hidden)');
    if (!anyOpen) document.body.style.overflow = '';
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
    // Strip adminPin before creating public share link
    const clean = JSON.parse(JSON.stringify(obj));
    if (clean.config) delete clean.config.adminPin;
    const json = JSON.stringify(clean);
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

  // ---------- Auth (Guest View vs Treasurer Login) ----------
  function loadAuthSession() {
    if (isSharedMode) {
      authSession = { isAdmin: false, name: '' };
      applyAuthMode();
      return;
    }
    try {
      const raw = sessionStorage.getItem(AUTH_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.isAdmin) {
          authSession = { isAdmin: true, name: parsed.name || 'Thủ quỹ' };
          applyAuthMode();
          return;
        }
      }
    } catch {
      // ignore
    }
    authSession = { isAdmin: false, name: '' };
    applyAuthMode();
  }

  function setAdminSession(isAdmin, name) {
    authSession = isAdmin ? { isAdmin: true, name: name || 'Thủ quỹ' } : { isAdmin: false, name: '' };
    try {
      if (isAdmin) {
        sessionStorage.setItem(AUTH_KEY, JSON.stringify(authSession));
      } else {
        sessionStorage.removeItem(AUTH_KEY);
      }
    } catch {
      // ignore
    }
    applyAuthMode();
    if (!isAdmin && $('tab-settings').classList.contains('active')) {
      switchTab('dashboard');
    }
    renderAll();
  }

  function applyAuthMode() {
    document.body.classList.toggle('mode-admin', authSession.isAdmin);
    document.body.classList.toggle('mode-guest', !authSession.isAdmin);

    const badge = $('role-badge');
    if (authSession.isAdmin) {
      badge.textContent = `Thủ quỹ: ${authSession.name}`;
      badge.className = 'role-badge role-admin';
      $('quick-greeting').textContent = `Xin chào ${authSession.name}!`;
      $('quick-hint').textContent = 'Bạn đang ở chế độ Quản trị — có thể thêm, sửa, xóa và chia sẻ sổ thu chi.';
    } else {
      badge.textContent = 'Chế độ Khách xem';
      badge.className = 'role-badge role-guest';
      $('quick-greeting').textContent = 'Chào mừng thành viên lớp A2K31!';
      $('quick-hint').textContent = 'Bạn đang ở chế độ xem công khai. Để chỉnh sửa số liệu, vui lòng bấm "Đăng nhập Thủ quỹ".';
    }
  }

  function switchTab(tabName) {
    if (tabName === 'settings' && !authSession.isAdmin) {
      tabName = 'dashboard';
    }
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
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
      version: 2,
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

  function computeTotals() {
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

    const totalPlanned = state.budget.reduce((sum, b) => sum + (Number(b.planned) || 0), 0);
    return { totalIncome, incomeCount, totalExpense, expenseCount, balance: totalIncome - totalExpense, totalPlanned };
  }

  function renderDashboard() {
    const t = computeTotals();

    $('stat-total-income').textContent = formatVND(t.totalIncome);
    $('stat-income-count').textContent = `${t.incomeCount} khoản thu`;
    $('stat-total-expense').textContent = formatVND(t.totalExpense);
    $('stat-expense-count').textContent = `${t.expenseCount} khoản chi`;

    const balEl = $('stat-balance');
    balEl.textContent = formatVND(t.balance);
    balEl.classList.remove('text-income', 'text-expense');
    balEl.classList.add(t.balance >= 0 ? 'text-income' : 'text-expense');
    $('stat-balance-note').textContent = t.balance >= 0 ? 'Quỹ đang dương' : 'Cảnh báo: Chi vượt thu!';

    const totalMembers = state.members.length;
    const paidMembers = state.members.filter((m) => m.status === 'paid' || m.status === 'sponsor').length;
    const pct = totalMembers > 0 ? Math.round((paidMembers / totalMembers) * 100) : 0;

    $('stat-member-progress').textContent = `${paidMembers}/${totalMembers}`;
    $('stat-progress-bar').style.width = `${pct}%`;
    $('stat-member-sub').textContent = `${pct}% thành viên đã đóng đủ`;

    // Recent 5 transactions
    const recent = [...state.transactions]
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id))
      .slice(0, 5);

    const recentBox = $('dash-recent-list');
    if (recent.length === 0) {
      recentBox.innerHTML = '<div class="empty-state">Chưa có giao dịch nào được ghi nhận.</div>';
    } else {
      recentBox.innerHTML = recent
        .map((tx) => {
          const isInc = tx.type === 'income';
          const sign = isInc ? '+' : '−';
          const cls = isInc ? 'text-income' : 'text-expense';
          return `
            <div class="recent-row">
              <div class="recent-main">
                <div class="recent-title">${escapeHtml(tx.title)}</div>
                <div class="recent-sub">${escapeHtml(formatDateVN(tx.date))} • ${escapeHtml(tx.category)}${tx.person ? ` • ${escapeHtml(tx.person)}` : ''}</div>
              </div>
              <div class="recent-amt ${cls}">${sign}${formatVND(tx.amount)}</div>
            </div>
          `;
        })
        .join('');
    }

    // Expense breakdown
    renderExpenseBreakdown();

    // Budget progress on Dashboard
    const budgetBox = $('dash-budget-overview');
    const usedPct = t.totalPlanned > 0 ? Math.min(100, Math.round((t.totalExpense / t.totalPlanned) * 100)) : 0;
    const diff = t.totalPlanned - t.totalExpense;
    budgetBox.innerHTML = `
      <div class="dash-budget-row">
        <span>Dự toán kế hoạch</span>
        <strong class="mono-num">${formatVND(t.totalPlanned)}</strong>
      </div>
      <div class="dash-budget-row">
        <span>Đã thực chi (${usedPct}%)</span>
        <strong class="mono-num text-expense">${formatVND(t.totalExpense)}</strong>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width:${usedPct}%; background:${diff < 0 ? 'var(--expense)' : 'var(--accent)'};"></div>
      </div>
      <div class="dash-budget-row">
        <span>${diff >= 0 ? 'Còn lại theo dự toán' : 'Vượt dự toán'}</span>
        <strong class="mono-num ${diff >= 0 ? 'text-income' : 'text-expense'}">${formatVND(Math.abs(diff))}</strong>
      </div>
    `;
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

    $('breakdown-total-label').textContent = formatVND(grand);
    const container = $('expense-breakdown');

    const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:12px 0;">Chưa có khoản chi nào.</div>';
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
    const filterCat = $('tx-filter-category').value;

    const filtered = state.transactions
      .filter((tx) => {
        if (currentTxTypeFilter !== 'all' && tx.type !== currentTxTypeFilter) return false;
        if (filterCat !== 'all' && tx.category !== filterCat) return false;
        if (query) {
          const hay = `${tx.title} ${tx.person} ${tx.category} ${tx.note} ${tx.method}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));

    let fIncome = 0;
    let fExpense = 0;
    filtered.forEach((tx) => {
      if (tx.type === 'income') fIncome += Number(tx.amount) || 0;
      else fExpense += Number(tx.amount) || 0;
    });
    $('tx-summary-inline').textContent = `${filtered.length} giao dịch • Thu: ${formatVND(fIncome)} • Chi: ${formatVND(fExpense)}`;

    const tbody = $('tx-tbody');
    const emptyEl = $('tx-empty');

    if (filtered.length === 0) {
      tbody.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }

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
            <td class="col-actions no-print admin-only">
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

    const totalAttendees = state.members.reduce((sum, m) => sum + (Number(m.attendees) || 0), 0);
    $('members-subtitle').textContent = `${state.members.length} thành viên trong danh sách • Dự kiến ${totalAttendees} người tham dự.`;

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
            <td class="col-actions no-print admin-only">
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
    let allExpenses = 0;
    state.transactions.forEach((tx) => {
      if (tx.type === 'expense') {
        const amt = Number(tx.amount) || 0;
        actualByCat[tx.category] = (actualByCat[tx.category] || 0) + amt;
        allExpenses += amt;
      }
    });

    let totalPlanned = 0;
    const tbody = $('budget-tbody');
    tbody.innerHTML = state.budget
      .map((item) => {
        const planned = Number(item.planned) || 0;
        const actual = actualByCat[item.category] || 0;
        const diff = planned - actual;
        totalPlanned += planned;

        const diffClass = diff >= 0 ? 'text-income' : 'text-expense';
        const diffLabel = diff >= 0 ? `Còn ${formatVND(diff)}` : `Vượt ${formatVND(Math.abs(diff))}`;

        return `
          <tr>
            <td><strong>${escapeHtml(item.category)}</strong></td>
            <td>${escapeHtml(item.note || '—')}</td>
            <td class="col-num mono-num">${formatVND(planned)}</td>
            <td class="col-num mono-num text-expense">${formatVND(actual)}</td>
            <td class="col-num mono-num ${diffClass}" style="font-weight:700;">${diffLabel}</td>
            <td class="col-actions no-print admin-only">
              <div class="row-actions">
                <button class="btn btn-sm btn-ghost" data-edit-budget="${escapeHtml(item.id)}" type="button">Sửa</button>
                <button class="btn btn-sm btn-danger-outline" data-delete-budget="${escapeHtml(item.id)}" type="button">Xóa</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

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
    $('cfg-admin-pin').value = '';
  }

  function renderAll() {
    renderHeader();
    renderDashboard();
    populateCategorySelects();
    renderTransactions();
    renderMembers();
    renderBudget();
    renderSettingsForm();
  }

  // ---------- Modals & Actions ----------
  function openTxModal(defaultType, editTx) {
    if (!authSession.isAdmin) {
      openModal('modal-login');
      return;
    }

    if (editTx) {
      $('tx-modal-title').textContent = 'Chỉnh sửa giao dịch';
      $('btn-submit-tx').textContent = 'Cập nhật';
      $('tx-id').value = editTx.id;
      document.querySelector(`input[name="txType"][value="${editTx.type}"]`).checked = true;
      populateCategorySelects();
      $('tx-amount').value = formatNumberInput(editTx.amount);
      $('tx-title').value = editTx.title;
      $('tx-category').value = editTx.category;
      $('tx-date').value = editTx.date || new Date().toISOString().slice(0, 10);
      $('tx-person').value = editTx.person || '';
      $('tx-method').value = editTx.method || 'Chuyển khoản';
      $('tx-note').value = editTx.note || '';
    } else {
      const t = defaultType === 'expense' ? 'expense' : 'income';
      $('tx-modal-title').textContent = t === 'income' ? 'Ghi nhận khoản Thu mới' : 'Ghi nhận khoản Chi mới';
      $('btn-submit-tx').textContent = 'Lưu giao dịch';
      $('tx-id').value = '';
      document.querySelector(`input[name="txType"][value="${t}"]`).checked = true;
      populateCategorySelects();
      $('tx-amount').value = '';
      $('tx-title').value = '';
      $('tx-date').value = new Date().toISOString().slice(0, 10);
      $('tx-person').value = authSession.name || '';
      $('tx-method').value = 'Chuyển khoản';
      $('tx-note').value = '';
    }

    openModal('modal-tx');
    setTimeout(() => $('tx-amount').focus(), 40);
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
          <strong>Chưa cập nhật số tài khoản thủ quỹ</strong>
          <p style="margin:6px 0 0;">Thủ quỹ đăng nhập và vào mục Cấu hình để nhập STK, mã VietQR sẽ tự động hiển thị tại đây.</p>
        </div>
      `;
    }

    openModal('modal-qr');
  }

  async function copyShareLink() {
    try {
      const encoded = encodeSharePayload(state);
      const url = `${window.location.origin}${window.location.pathname}#share=${encoded}`;
      await navigator.clipboard.writeText(url);
      showToast('Đã sao chép link công khai! Gửi vào nhóm lớp để mọi người cùng xem.');
    } catch {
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
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Dashboard shortcuts
    $('btn-dash-go-tx').addEventListener('click', () => switchTab('transactions'));
    $('btn-see-all-tx').addEventListener('click', () => switchTab('transactions'));
    $('btn-see-budget').addEventListener('click', () => switchTab('budget'));
    $('btn-dash-add-income').addEventListener('click', () => openTxModal('income'));
    $('btn-dash-add-expense').addEventListener('click', () => openTxModal('expense'));
    $('btn-open-income-modal').addEventListener('click', () => openTxModal('income'));
    $('btn-open-expense-modal').addEventListener('click', () => openTxModal('expense'));

    // Auth Login / Logout
    $('btn-open-login').addEventListener('click', () => {
      $('login-error').classList.add('hidden');
      $('login-pin').value = '';
      openModal('modal-login');
      setTimeout(() => $('login-pin').focus(), 40);
    });

    $('login-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const enteredPin = ($('login-pin').value || '').trim();
      const expectedPin = (state.config.adminPin || DEFAULTS.DEFAULT_PIN).trim();
      if (enteredPin.toLowerCase() !== expectedPin.toLowerCase()) {
        $('login-error').classList.remove('hidden');
        $('login-pin').select();
        return;
      }
      const name = ($('login-name').value || '').trim() || 'Thủ quỹ A2K31';
      closeModal('modal-login');
      setAdminSession(true, name);
      showToast(`Đã đăng nhập chế độ Thủ quỹ (${name}).`);
    });

    $('btn-logout').addEventListener('click', () => {
      setAdminSession(false);
      showToast('Đã chuyển về chế độ Khách xem.');
    });

    // Numeric input formatting
    ['tx-amount', 'cfg-default-fee', 'member-expected', 'member-paid', 'budget-planned'].forEach((id) => {
      $(id).addEventListener('input', (e) => {
        e.target.value = formatNumberInput(e.target.value);
      });
    });

    // Quick amount chips
    document.querySelectorAll('[data-quick-amount]').forEach((chip) => {
      chip.addEventListener('click', () => {
        $('tx-amount').value = formatNumberInput(chip.dataset.quickAmount);
      });
    });

    // Transaction type radio -> update categories
    document.querySelectorAll('input[name="txType"]').forEach((r) => {
      r.addEventListener('change', populateCategorySelects);
    });

    // Submit transaction modal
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

      closeModal('modal-tx');
      saveState();
    });

    // Fast filter chips in Thu / Chi tab
    document.querySelectorAll('.filter-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        currentTxTypeFilter = chip.dataset.txType;
        document.querySelectorAll('.filter-chip').forEach((c) => c.classList.toggle('active', c === chip));
        renderTransactions();
      });
    });

    $('tx-search').addEventListener('input', renderTransactions);
    $('tx-filter-category').addEventListener('change', renderTransactions);

    // Transaction table row actions
    $('tx-tbody').addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-edit-tx]');
      if (editBtn) {
        const tx = state.transactions.find((t) => t.id === editBtn.dataset.editTx);
        if (tx) openTxModal(tx.type, tx);
        return;
      }

      const delBtn = e.target.closest('[data-delete-tx]');
      if (delBtn) {
        const id = delBtn.dataset.deleteTx;
        if (!window.confirm('Bạn có chắc muốn xóa giao dịch này khỏi sổ thu chi?')) return;
        state.transactions = state.transactions.filter((t) => t.id !== id);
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
      openModal('modal-member');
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

      closeModal('modal-member');
      saveState();
    });

    $('btn-open-bulk-member').addEventListener('click', () => {
      $('bulk-member-names').value = '';
      openModal('modal-bulk-member');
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
      closeModal('modal-bulk-member');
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
        openModal('modal-member');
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
      openModal('modal-budget');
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
      closeModal('modal-budget');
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
        openModal('modal-budget');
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
      const newPin = ($('cfg-admin-pin').value || '').trim();
      state.config = {
        className: $('cfg-class-name').value.trim() || 'A2K31 - THPT Nghi Lộc 3',
        eventTitle: $('cfg-event-title').value.trim() || 'Kế Hoạch Thu / Chi Họp Lớp A2K31',
        eventDate: $('cfg-event-date').value.trim(),
        eventLocation: $('cfg-event-location').value.trim(),
        defaultFee: parseNumberInput($('cfg-default-fee').value) || 500000,
        bankId: $('cfg-bank-id').value,
        bankAccount: $('cfg-bank-account').value.trim(),
        accountName: $('cfg-account-name').value.trim(),
        transferMemo: $('cfg-transfer-memo').value.trim(),
        adminPin: newPin || state.config.adminPin || DEFAULTS.DEFAULT_PIN
      };
      saveState();
      showToast(newPin ? 'Đã lưu cấu hình & đổi mã PIN Thủ quỹ.' : 'Đã lưu cấu hình kế hoạch họp lớp.');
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
      closeModal('modal-qr');
      switchTab('settings');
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
      loadAuthSession();
      renderAll();
      showToast('Đã quay về dữ liệu trên máy của bạn.');
    });

    // Close modals
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeModal(btn.dataset.closeModal);
      });
    });

    document.querySelectorAll('.modal-overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal(overlay);
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-overlay:not(.hidden)').forEach((overlay) => closeModal(overlay));
      }
    });
  }

  // ---------- Init ----------
  state = loadState();
  loadAuthSession();
  bindEvents();
  renderAll();
})();
