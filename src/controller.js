const L = require('../../utils/ledger');
Page({
  data: { tab: 'home', statusBar: 24, month: L.today().slice(0,7), filter: 'all', query: '', vm: {}, categories: [], editor: false, budgetEditor: false, exportEditor: false, exportYear: 2026, reportSummary: {}, reportsReady: false, reportHint: '', reportKind: {}, form: {}, budgetInput: '', storageError: false, today: L.today(), version: '1.4.0 网页版', account: 'personal', accountName: '个人消费', batchMode: false, selectedIds: [], selectedCount: 0, allVisibleSelected: false, publicMonthSummary: {}, dailyDetails: false },
  onLoad() {
    try { const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync(); this.setData({ statusBar: info.statusBarHeight || 24 }); } catch (_) {}
    try {
      const value = wx.getStorageSync(L.KEY);
      this.workspace = L.normalizeWorkspace(value);
      if (value && value.version === 1) wx.setStorageSync(L.KEY, this.workspace);
    } catch (error) {
      this.workspace = L.emptyWorkspace(); this.setData({ storageError: true });
      wx.showModal({ title: '暂时无法读取账本', content: '请重新打开应用后再试。现有缓存不会被覆盖。', showCancel: false });
    }
    this.refresh();
  },
  onShow() {
    if (!this.book) return;
    this.setData({ tab: 'home', editor: false, budgetEditor: false, form: {}, month: L.today().slice(0,7), filter: 'all', query: '', batchMode: false, selectedIds: [], selectedCount: 0, allVisibleSelected: false });
    this.refresh();
  },
  refresh() {
    const account = this.workspace.activeAccount;
    this.book = this.workspace.accounts[account];
    const vm = L.summary(this.book, this.data.month, this.data.filter, this.data.query);
    const monthSummary = this.publicMonthSummary();
    const visibleRows = vm.groups.flatMap(group => group.rows);
    vm.visibleCount = visibleRows.length;
    vm.visibleExpenseText = L.money(visibleRows.filter(row => row.type === 'expense').reduce((sum, row) => sum + row.amount, 0));
    vm.visibleIncomeText = L.money(visibleRows.filter(row => row.type === 'income').reduce((sum, row) => sum + row.amount, 0));
    vm.groups.forEach(group => group.rows.forEach(row => {
      if (account === 'public') {
        const kind = row.type === 'expense' ? L.reportClass(row) : null;
        row.reportGroupName = kind ? kind.groupName : '';
        row.reportColumnName = kind ? kind.columnName : '';
        row.reportGroup = kind ? kind.group : '';
        row.reportColumn = kind ? kind.column : '';
      }
      row.selected = this.data.selectedIds.includes(row.id);
    }));
    const visibleIds = vm.groups.reduce((ids, group) => ids.concat(group.rows.map(row => row.id)), []);
    const selectedCount = vm.groups.reduce((count, group) => count + group.rows.filter(row => row.selected).length, 0);
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every(id => this.data.selectedIds.includes(id));
    this.setData({ account, accountName: L.accountNames[account], vm, publicMonthSummary: monthSummary, selectedCount, allVisibleSelected, today: L.today() });
  },
  publicMonthSummary() { return L.reportStatistics(this.book, this.data.month); },
  toggleDailyDetails() { this.setData({ dailyDetails: !this.data.dailyDetails }); },
  commit(book) {
    if (this.data.storageError) { wx.showToast({ title: '请重新打开应用后再试', icon: 'none' }); return false; }
    try {
      const accounts = Object.assign({}, this.workspace.accounts, { [this.data.account]: L.normalize(book) });
      const next = L.normalizeWorkspace(Object.assign({}, this.workspace, { accounts }));
      wx.setStorageSync(L.KEY, next); this.workspace = next; this.refresh(); return true;
    }
    catch (_) { wx.showToast({ title: '保存失败，请检查设备存储空间', icon: 'none' }); return false; }
  },
  switchAccount(e) {
    const account = e.currentTarget.dataset.account;
    if (!Object.prototype.hasOwnProperty.call(L.accountNames, account) || account === this.data.account || this.data.editor || this.data.budgetEditor || this.data.exportEditor) return;
    if (this.data.storageError) { wx.showToast({ title: '请重新打开应用后再试', icon: 'none' }); return; }
    const next = Object.assign({}, this.workspace, { activeAccount: account });
    try { wx.setStorageSync(L.KEY, next); }
    catch (_) { wx.showToast({ title: '切换失败，请检查设备存储空间', icon: 'none' }); return; }
    this.workspace = next;
    this.setData({ filter: 'all', query: '', form: {}, batchMode: false, selectedIds: [], selectedCount: 0, allVisibleSelected: false }); this.refresh();
    wx.pageScrollTo({ scrollTop: 0, duration: 150 });
  },
  switchTab(e) { this.setData({ tab: e.currentTarget.dataset.tab, filter: 'all', query: '', batchMode: false, selectedIds: [], selectedCount: 0, allVisibleSelected: false }); this.refresh(); wx.pageScrollTo({ scrollTop: 0, duration: 150 }); },
  allBills() { this.setData({ tab: 'bills', filter: 'all', query: '', batchMode: false, selectedIds: [], selectedCount: 0, allVisibleSelected: false }); this.refresh(); wx.pageScrollTo({ scrollTop: 0, duration: 150 }); },
  changeMonth(e) { this.setData({ month: e.detail.value.slice(0,7), batchMode: false, selectedIds: [], selectedCount: 0, allVisibleSelected: false }); this.refresh(); },
  previousMonth() { this.setData({ month: L.shiftMonth(this.data.month, -1), batchMode: false, selectedIds: [], selectedCount: 0, allVisibleSelected: false }); this.refresh(); },
  nextMonth() { this.setData({ month: L.shiftMonth(this.data.month, 1), batchMode: false, selectedIds: [], selectedCount: 0, allVisibleSelected: false }); this.refresh(); },
  setFilter(e) { this.setData({ filter: e.currentTarget.dataset.filter, selectedIds: [], selectedCount: 0, allVisibleSelected: false }); this.refresh(); },
  openPublicFilter(e) { this.setData({ tab: 'bills', filter: e.currentTarget.dataset.filter || 'all', query: '', batchMode: false, selectedIds: [], selectedCount: 0, allVisibleSelected: false }); this.refresh(); wx.pageScrollTo({ scrollTop: 0, duration: 150 }); },
  search(e) { this.setData({ query: e.detail.value, selectedIds: [], selectedCount: 0, allVisibleSelected: false }); this.refresh(); },
  addEntry() { this.setData({ editor: true, form: { id: '', type: 'expense', category: 'food', amount: '', note: '', spec: '', reportGroup: this.data.account === 'public' ? 'general' : '', reportColumn: this.data.account === 'public' ? 'food' : '', date: L.today() }, categories: L.categories.filter(c => c.type === 'expense') }); this.updateReportHint(); },
  editEntry(e) {
    const r = this.book.transactions.find(t => t.id === e.currentTarget.dataset.id); if (!r) return;
    const kind = this.data.account === 'public' && r.type === 'expense' ? L.reportClass(r) : null;
    this.setData({ editor: true, form: Object.assign({ spec: '', reportGroup: this.data.account === 'public' ? 'general' : '', reportColumn: this.data.account === 'public' ? 'food' : '' }, r, kind ? { reportGroup: kind.group, reportColumn: kind.column } : {}, { amount: (r.amount / 100).toFixed(2) }), categories: L.categories.filter(c => c.type === r.type) }); this.updateReportHint();
  },
  closeEditor() { this.exportGeneration = (this.exportGeneration || 0) + 1; this.reportFiles = null; this.setData({ editor: false, budgetEditor: false, exportEditor: false }); },
  handleBillTap(e) { if (this.data.batchMode) this.toggleSelected(e.currentTarget.dataset.id); else this.editEntry(e); },
  toggleBatchMode() { const enabled = !this.data.batchMode; this.setData({ batchMode: enabled, selectedIds: [], selectedCount: 0, allVisibleSelected: false }); this.refresh(); },
  toggleSelected(id) { if (!this.data.batchMode || !id) return; const selectedIds = this.data.selectedIds.includes(id) ? this.data.selectedIds.filter(value => value !== id) : this.data.selectedIds.concat(id); this.setData({ selectedIds }); this.refresh(); },
  selectAllVisible() { if (!this.data.batchMode) return; const visibleIds = this.data.vm.groups.reduce((ids, group) => ids.concat(group.rows.map(row => row.id)), []); const selectedIds = this.data.allVisibleSelected ? [] : visibleIds; this.setData({ selectedIds }); this.refresh(); },
  batchDelete() {
    if (!this.data.batchMode || !this.data.selectedIds.length) return;
    const selected = this.data.selectedIds.slice();
    wx.showModal({ title: '删除选中的 ' + selected.length + ' 笔记录？', content: '只会删除当前账本中勾选的记录，删除后无法恢复。', confirmText: '批量删除', confirmColor: '#c16b58', success: result => {
      if (!result.confirm) return;
      const book = Object.assign({}, this.book, { transactions: this.book.transactions.filter(t => !selected.includes(t.id)) });
      if (this.commit(book)) { this.setData({ batchMode: false, selectedIds: [], selectedCount: 0, allVisibleSelected: false }); this.refresh(); wx.showToast({ title: '已删除 ' + selected.length + ' 笔', icon: 'success' }); }
    } });
  },
  noop() {},
  setType(e) { const type = e.currentTarget.dataset.type; if (type === this.data.form.type) return; const categories = L.categories.filter(c => c.type === type); this.setData({ 'form.type': type, 'form.category': categories[0].id, categories }); this.updateReportHint(); },
  setCategory(e) { this.setData({ 'form.category': e.currentTarget.dataset.id }); this.updateReportHint(); },
  inputAmount(e) { this.setData({ 'form.amount': e.detail.value }); },
  inputNote(e) { this.setData({ 'form.note': e.detail.value }); },
  inputSpec(e) { this.setData({ 'form.spec': e.detail.value }); },
  updateReportHint() {
    if (this.data.account !== 'public' || this.data.form.type !== 'expense') {
      this.setData({ reportHint: this.data.form.type === 'income' ? '公账收入 · 不计入报销' : '', reportKind: {} });
      return;
    }
    const kind = L.reportClass(this.data.form);
    const patch = { reportHint: kind.groupName + ' · ' + kind.columnName, reportKind: kind };
    this.setData(patch);
  },
  setReportGroup(e) {
    const group = e.currentTarget.dataset.value;
    if (!Object.prototype.hasOwnProperty.call(L.reportGroupNames, group)) return;
    const patch = { 'form.reportGroup': group };
    if (group === 'drinks' && this.data.form.reportColumn === 'parttime') patch['form.reportColumn'] = 'food';
    this.setData(patch); this.updateReportHint();
  },
  setReportColumn(e) {
    const column = e.currentTarget.dataset.value;
    if (!Object.prototype.hasOwnProperty.call(L.reportColumnNames, column) || (this.data.form.reportGroup === 'drinks' && column === 'parttime')) return;
    this.setData({ 'form.reportColumn': column }); this.updateReportHint();
  },
  inputDate(e) { this.setData({ 'form.date': e.detail.value }); },
  saveEntry() {
    if (!this.data.editor) return;
    let candidate;
    try { candidate = L.saveEntry(this.book, this.data.form); }
    catch (e) { wx.showToast({ title: e.message, icon: 'none' }); return; }
    const savedAccount = this.data.account;
    const finish = book => { if (this.commit(book)) { if (typeof wx.hideKeyboard === 'function') wx.hideKeyboard(); this.setData({ editor: false, budgetEditor: false, tab: savedAccount === 'public' ? 'bills' : 'stats', month: this.data.form.date.slice(0,7), query: '', filter: 'all', form: {}, batchMode: false, selectedIds: [], selectedCount: 0, allVisibleSelected: false }); this.refresh(); wx.pageScrollTo({ scrollTop: 0, duration: 150 }); wx.showToast({ title: savedAccount === 'public' ? '已记入公账' : '记好啦，喵～', icon: 'success' }); } };
    finish(candidate);
  },
  deleteEntry() { wx.showModal({ title: '删除这笔记录？', content: '删除后无法恢复，统计数据会同步更新。', confirmText: '删除', confirmColor: '#c16b58', success: result => { if (result.confirm && this.commit(Object.assign({}, this.book, { transactions: this.book.transactions.filter(t => t.id !== this.data.form.id) }))) { this.setData({ editor: false }); wx.showToast({ title: '已删除', icon: 'success' }); } } }); },
  openBudget() { this.setData({ budgetEditor: true, budgetInput: (this.book.budget / 100).toFixed(2) }); },
  inputBudget(e) { this.setData({ budgetInput: e.detail.value }); },
  saveBudget() { try { const value = String(this.data.budgetInput).trim(); const budget = /^0+(\.0{1,2})?$/.test(value) ? 0 : L.parseAmount(value); if (this.commit(Object.assign({}, this.book, { budget }))) { this.setData({ budgetEditor: false }); wx.showToast({ title: '预算已更新', icon: 'success' }); } } catch (e) { wx.showToast({ title: e.message, icon: 'none' }); } },
  clearBook() { wx.showModal({ title: '清空' + this.data.accountName + '账单？', content: '当前账本的全部收支记录将删除，月预算会保留。此操作无法恢复，建议先导出当前账本。另一个账本不受影响。', confirmText: '确认清空', confirmColor: '#c16b58', success: result => { if (result.confirm && this.commit(Object.assign(L.empty(), { budget: this.book.budget }))) { this.setData({ batchMode: false, selectedIds: [], selectedCount: 0 }); this.refresh(); wx.showToast({ title: '当前账本已清空', icon: 'success' }); } } }); },
  exportBook() {
    if (this.data.account === 'public') {
      this.setData({ exportEditor: true, exportYear: Number(this.data.month.slice(0, 4)) }); this.prepareReports(); return;
    }
    this.exportCsv();
  },
  async prepareReports() {
    const generation = this.exportGeneration = (this.exportGeneration || 0) + 1;
    this.reportFiles = null;
    const year = this.data.exportYear;
    this.setData({ reportsReady: false, reportSummary: window.MeowReports.summary(this.book, year) });
    try {
      const files = await Promise.all(['general', 'drinks'].map(group => window.MeowReports.build(this.book, year, group)));
      if (generation !== this.exportGeneration || !this.data.exportEditor) return;
      this.reportFiles = { general: files[0], drinks: files[1] }; this.setData({ reportsReady: true });
    } catch (_) { if (generation === this.exportGeneration) wx.showToast({ title: '报销单生成失败，请重新打开导出面板', icon: 'none' }); }
  },
  changeExportYear(e) {
    const year = this.data.exportYear + Number(e.currentTarget.dataset.offset);
    if (year < 2000 || year > 2100) return;
    this.setData({ exportYear: year }); this.prepareReports();
  },
  exportReport(e) {
    const file = this.reportFiles && this.reportFiles[e.currentTarget.dataset.group];
    if (!this.data.reportsReady || !file || !this.data.exportEditor || this.data.account !== 'public') return;
    const filePath = wx.env.USER_DATA_PATH + '/' + file.filename;
    wx.getFileSystemManager().writeFile({ filePath, data: file.data, success: () => wx.shareFileMessage({ filePath, fileName: file.filename, mimeType: file.mimeType, fail: e => { if (!/cancel/.test(e.errMsg || '')) wx.showToast({ title: '导出失败，请重试', icon: 'none' }); } }) });
  },
  exportCsv() {
    const filename = 'meow-ledger-' + this.data.account + '-' + L.today() + '.csv';
    const filePath = wx.env.USER_DATA_PATH + '/' + filename;
    wx.getFileSystemManager().writeFile({ filePath, data: L.csv(this.book, this.data.accountName), encoding: 'utf8', success: () => {
      if (typeof wx.shareFileMessage === 'function') wx.shareFileMessage({ filePath, fileName: filename, fail: e => { if (!/cancel/.test(e.errMsg || '')) wx.showToast({ title: '请重试或检查存储空间', icon: 'none' }); } });
      else wx.setClipboardData({ data: L.csv(this.book, this.data.accountName), success: () => wx.showToast({ title: '账单已复制，可粘贴到表格', icon: 'none' }) });
    }, fail: () => wx.showToast({ title: '导出失败，请检查存储空间', icon: 'none' }) });
  },
  showPrivacy() { wx.showModal({ title: '给你安心的小账本', content: '个人消费与公账分别记账、统计和设置预算，均仅保存在当前设备的 浏览器本地存储中。公账是本机独立账本，不提供多人共享。不上传服务器，也不读取微信支付账单。清除缓存、清除网站数据或更换设备可能导致数据丢失，记得分别导出两个账本。', showCancel: false, confirmText: '知道啦', confirmColor: '#65744d' }); },
  installHelp() { wx.showModal({ title: '把账本放到手机桌面', content: 'iPhone：用 Safari 打开本页面，点击分享按钮，再选择「添加到主屏幕」。如有「作为网页 App 打开」，请保持开启。\n\n添加后点桌面图标即可使用。首次联网加载完成后可离线记账；账单保存在这台设备中。', showCancel: false, confirmText: '知道啦' }); },
  onShareAppMessage() { return { title: '喵喵账本｜把生活记成喜欢的样子', path: '/pages/index/index' }; }
});
