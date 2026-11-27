const L = require('../../utils/ledger');
Page({
  data: { tab: 'home', statusBar: 24, month: L.today().slice(0,7), filter: 'all', query: '', vm: {}, categories: [], editor: false, budgetEditor: false, form: {}, budgetInput: '', storageError: false, today: L.today(), version: '1.0.2' },
  onLoad() {
    try { const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync(); this.setData({ statusBar: info.statusBarHeight || 24 }); } catch (_) {}
    try {
      const value = wx.getStorageSync(L.KEY);
      this.book = value ? L.normalize(value) : L.seed();
      if (!value) wx.setStorageSync(L.KEY, this.book);
    } catch (error) {
      this.book = L.empty(); this.setData({ storageError: true });
      wx.showModal({ title: '暂时无法读取账本', content: '请重新打开小程序后再试。现有缓存不会被覆盖。', showCancel: false });
    }
    this.refresh();
  },
  onShow() {
    if (!this.book) return;
    this.setData({ tab: 'home', editor: false, budgetEditor: false, form: {}, month: L.today().slice(0,7), filter: 'all', query: '' });
    this.refresh();
  },
  refresh() { this.setData({ vm: L.summary(this.book, this.data.month, this.data.filter, this.data.query), today: L.today() }); },
  commit(book) {
    if (this.data.storageError) { wx.showToast({ title: '请重新打开小程序后再试', icon: 'none' }); return false; }
    try { wx.setStorageSync(L.KEY, book); this.book = book; this.refresh(); return true; }
    catch (_) { wx.showToast({ title: '保存失败，请检查设备存储空间', icon: 'none' }); return false; }
  },
  switchTab(e) { this.setData({ tab: e.currentTarget.dataset.tab, filter: 'all', query: '' }); this.refresh(); wx.pageScrollTo({ scrollTop: 0, duration: 150 }); },
  allBills() { this.setData({ tab: 'bills', filter: 'all', query: '' }); this.refresh(); wx.pageScrollTo({ scrollTop: 0, duration: 150 }); },
  changeMonth(e) { this.setData({ month: e.detail.value.slice(0,7) }); this.refresh(); },
  previousMonth() { this.setData({ month: L.shiftMonth(this.data.month, -1) }); this.refresh(); },
  nextMonth() { this.setData({ month: L.shiftMonth(this.data.month, 1) }); this.refresh(); },
  setFilter(e) { this.setData({ filter: e.currentTarget.dataset.filter }); this.refresh(); },
  search(e) { this.setData({ query: e.detail.value }); this.refresh(); },
  addEntry() { this.setData({ editor: true, form: { id: '', type: 'expense', category: 'food', amount: '', note: '', date: L.today() }, categories: L.categories.filter(c => c.type === 'expense') }); },
  editEntry(e) {
    const r = this.book.transactions.find(t => t.id === e.currentTarget.dataset.id); if (!r) return;
    this.setData({ editor: true, form: Object.assign({}, r, { amount: (r.amount / 100).toFixed(2) }), categories: L.categories.filter(c => c.type === r.type) });
  },
  closeEditor() { this.setData({ editor: false, budgetEditor: false }); },
  noop() {},
  setType(e) { const type = e.currentTarget.dataset.type; if (type === this.data.form.type) return; const categories = L.categories.filter(c => c.type === type); this.setData({ 'form.type': type, 'form.category': categories[0].id, categories }); },
  setCategory(e) { this.setData({ 'form.category': e.currentTarget.dataset.id }); },
  inputAmount(e) { this.setData({ 'form.amount': e.detail.value }); },
  inputNote(e) { this.setData({ 'form.note': e.detail.value }); },
  inputDate(e) { this.setData({ 'form.date': e.detail.value }); },
  saveEntry() {
    if (!this.data.editor) return;
    let candidate;
    try { candidate = L.saveEntry(this.book, this.data.form); }
    catch (e) { wx.showToast({ title: e.message, icon: 'none' }); return; }
    const finish = book => { if (this.commit(book)) { if (typeof wx.hideKeyboard === 'function') wx.hideKeyboard(); this.setData({ editor: false, budgetEditor: false, tab: 'stats', month: this.data.form.date.slice(0,7), query: '', filter: 'all', form: {} }); this.refresh(); wx.pageScrollTo({ scrollTop: 0, duration: 150 }); wx.showToast({ title: '记好啦，喵～', icon: 'success' }); } };
    if (this.book.isDemo && !this.data.form.id) {
      wx.showModal({ title: '开启自己的小账本', content: '保存这笔真实账单时，将清空当前示例记录。月预算会保留。', confirmText: '开始记账', confirmColor: '#65744d', success: result => { if (result.confirm) finish(L.saveEntry(Object.assign(L.empty(), { budget: this.book.budget }), this.data.form)); } });
    } else finish(candidate);
  },
  deleteEntry() { wx.showModal({ title: '删除这笔记录？', content: '删除后无法恢复，统计数据会同步更新。', confirmText: '删除', confirmColor: '#c16b58', success: result => { if (result.confirm && this.commit(Object.assign({}, this.book, { transactions: this.book.transactions.filter(t => t.id !== this.data.form.id) }))) { this.setData({ editor: false }); wx.showToast({ title: '已删除', icon: 'success' }); } } }); },
  openBudget() { this.setData({ budgetEditor: true, budgetInput: (this.book.budget / 100).toFixed(2) }); },
  inputBudget(e) { this.setData({ budgetInput: e.detail.value }); },
  saveBudget() { try { const budget = L.parseAmount(this.data.budgetInput); if (this.commit(Object.assign({}, this.book, { budget }))) { this.setData({ budgetEditor: false }); wx.showToast({ title: '预算已更新', icon: 'success' }); } } catch (e) { wx.showToast({ title: e.message, icon: 'none' }); } },
  clearBook() { wx.showModal({ title: this.book.isDemo ? '清空示例，开始记账？' : '清空全部账单？', content: '所有收支记录将删除，月预算会保留。此操作无法恢复，建议先导出账单。', confirmText: '确认清空', confirmColor: '#c16b58', success: result => { if (result.confirm && this.commit(Object.assign(L.empty(), { budget: this.book.budget }))) wx.showToast({ title: '账本准备好啦', icon: 'success' }); } }); },
  loadDemo() { wx.showModal({ title: '查看示例账本？', content: '示例数据会替换当前账单。建议先导出已有记录。', confirmText: '载入示例', confirmColor: '#65744d', success: r => { if (r.confirm && this.commit(L.seed())) { this.setData({ month: L.today().slice(0,7) }); this.refresh(); } } }); },
  exportBook() {
    const filename = 'meow-ledger-' + L.today() + '.csv';
    const filePath = wx.env.USER_DATA_PATH + '/' + filename;
    wx.getFileSystemManager().writeFile({ filePath, data: L.csv(this.book), encoding: 'utf8', success: () => {
      if (typeof wx.shareFileMessage === 'function') wx.shareFileMessage({ filePath, fileName: filename, fail: e => { if (!/cancel/.test(e.errMsg || '')) wx.showToast({ title: '请重试或更新微信后导出', icon: 'none' }); } });
      else wx.setClipboardData({ data: L.csv(this.book), success: () => wx.showToast({ title: '账单已复制，可粘贴到表格', icon: 'none' }) });
    }, fail: () => wx.showToast({ title: '导出失败，请检查存储空间', icon: 'none' }) });
  },
  showPrivacy() { wx.showModal({ title: '给你安心的小账本', content: '账单仅保存在当前设备的微信本地缓存中，不上传服务器，也不读取微信支付账单。清除缓存、卸载微信或更换设备可能导致数据丢失，记得定期导出。', showCancel: false, confirmText: '知道啦', confirmColor: '#65744d' }); },
  onShareAppMessage() { return { title: '喵喵账本｜把生活记成喜欢的样子', path: '/pages/index/index' }; }
});
