/* ==========================================================================
   旅途小帳本 — Tab 2: Travel Expense Tracker, Summary & Receipt AI OCR
   ========================================================================== */

window.TripLedger = window.TripLedger || {};

(function (TL) {
  'use strict';

  var expenses = [];
  var viewScope = 'all'; // 'all' | 'today'
  var filterCategory = null; // null or category id

  // Current editing form state
  var editingId = null;
  var currentReceiptDataUrl = '';
  var selectedCategory = 'food';

  var els = {};

  function cacheDom() {
    els.scopeAllBtn = document.getElementById('btn-scope-all');
    els.scopeTodayBtn = document.getElementById('btn-scope-today');
    els.summaryLabel = document.getElementById('summary-scope-label');
    els.summaryTotal = document.getElementById('summary-total-twd');
    els.summaryCount = document.getElementById('summary-count');
    els.catBarTrack = document.getElementById('cat-bar-track');
    els.catChips = document.getElementById('cat-chips');
    els.expenseGroups = document.getElementById('expense-groups');

    els.fabScan = document.getElementById('btn-fab-scan');
    els.fabManual = document.getElementById('btn-fab-manual');
    els.cameraInput = document.getElementById('receipt-camera-input');
    els.galleryInput = document.getElementById('receipt-gallery-input');

    // Scan source action sheet
    els.pickCameraBtn = document.getElementById('btn-pick-camera');
    els.pickGalleryBtn = document.getElementById('btn-pick-gallery');
    els.pickManualBtn = document.getElementById('btn-pick-manual');

    // OCR overlay
    els.ocrOverlay = document.getElementById('ocr-overlay');
    els.ocrPreviewImg = document.getElementById('ocr-preview-img');

    // Expense modal fields
    els.modalTitle = document.getElementById('expense-modal-title');
    els.banner = document.getElementById('expense-form-banner');
    els.receiptBox = document.getElementById('receipt-preview-box');
    els.receiptThumb = document.getElementById('form-receipt-thumb');
    els.receiptChangeBtn = document.getElementById('btn-change-receipt');
    els.receiptRemoveBtn = document.getElementById('btn-remove-receipt');
    els.addReceiptBtnWrap = document.getElementById('add-receipt-btn-wrap');
    els.addReceiptBtn = document.getElementById('btn-add-receipt-inline');

    els.inputMerchant = document.getElementById('exp-merchant');
    els.inputDate = document.getElementById('exp-date');
    els.inputCurrency = document.getElementById('exp-currency');
    els.inputAmount = document.getElementById('exp-amount');
    els.inputCardFeeRow = document.getElementById('exp-card-fee-row');
    els.inputCardFee = document.getElementById('exp-card-fee');
    els.inputNote = document.getElementById('exp-note');
    els.catSelector = document.getElementById('exp-cat-selector');
    els.twdPreviewLabel = document.getElementById('exp-twd-preview-label');
    els.twdPreviewVal = document.getElementById('exp-twd-preview');
    els.twdPreviewRate = document.getElementById('exp-twd-rate-hint');
    els.deleteBtn = document.getElementById('btn-delete-expense');
    els.saveBtn = document.getElementById('btn-save-expense');
  }

  function populateCurrencySelect(selectedCode) {
    var pinned = TL.Settings.getPinnedCurrencies();
    var allCodes = pinned.slice();
    TL.CURRENCIES.forEach(function (c) {
      if (allCodes.indexOf(c.code) < 0) allCodes.push(c.code);
    });
    if (selectedCode && allCodes.indexOf(selectedCode) < 0) {
      allCodes.unshift(selectedCode);
    }

    var html = '';
    allCodes.forEach(function (code) {
      var m = TL.getCurrencyMeta(code);
      html += '<option value="' + code + '">' + m.flag + ' ' + code + ' ' + m.name + '</option>';
    });
    els.inputCurrency.innerHTML = html;
    els.inputCurrency.value = selectedCode || 'TWD';
  }

  function renderCategorySelector() {
    var html = '';
    TL.CATEGORIES.forEach(function (cat) {
      var sel = cat.id === selectedCategory ? ' selected' : '';
      html += '<button type="button" class="cat-opt-btn' + sel + '" data-cat-opt="' + cat.id + '">' +
        '<span>' + cat.icon + '</span><span>' + cat.label + '</span>' +
      '</button>';
    });
    els.catSelector.innerHTML = html;
  }

  function updateTwdPreview() {
    var code = els.inputCurrency.value || 'TWD';
    var isForeign = code !== 'TWD';
    if (els.inputCardFeeRow) {
      els.inputCardFeeRow.style.display = isForeign ? 'flex' : 'none';
    }
    var useFee = isForeign && !!(els.inputCardFee && els.inputCardFee.checked);
    var amount = parseFloat(els.inputAmount.value);
    if (!Number.isFinite(amount) || amount < 0) amount = 0;
    var twd = TL.Rates.toTwd(amount, code, useFee);
    els.twdPreviewVal.textContent = '約 ' + TL.formatTwd(twd);
    if (els.twdPreviewLabel) {
      els.twdPreviewLabel.textContent = useFee ? '依當下匯率換算台幣（含 1.5% 刷卡費）' : '依當下匯率換算台幣';
    }
    els.twdPreviewRate.textContent = TL.Rates.getUnitTwdLabel(code, useFee);
  }

  function updateReceiptPreviewUI() {
    if (currentReceiptDataUrl) {
      els.receiptBox.style.display = 'flex';
      els.addReceiptBtnWrap.style.display = 'none';
      els.receiptThumb.src = currentReceiptDataUrl;
    } else {
      els.receiptBox.style.display = 'none';
      els.addReceiptBtnWrap.style.display = 'block';
      els.receiptThumb.removeAttribute('src');
    }
  }

  function setBanner(type, htmlContent) {
    if (!htmlContent) {
      els.banner.className = 'info-banner hidden';
      els.banner.innerHTML = '';
      return;
    }
    els.banner.className = 'info-banner' + (type === 'success' ? ' success' : '');
    els.banner.innerHTML = htmlContent;
  }

  function getFilteredExpenses() {
    var today = TL.getTodayISO();
    return expenses.filter(function (ex) {
      if (viewScope === 'today' && ex.date !== today) return false;
      return true;
    });
  }

  function renderSummaryAndList() {
    var scoped = getFilteredExpenses();
    var totalTwd = 0;
    var catTotals = {};
    TL.CATEGORIES.forEach(function (c) { catTotals[c.id] = 0; });

    scoped.forEach(function (ex) {
      var twd = Number(ex.twdAmount) || 0;
      totalTwd += twd;
      var cid = catTotals[ex.category] !== undefined ? ex.category : 'other';
      catTotals[cid] += twd;
    });

    els.summaryLabel.textContent = viewScope === 'today' ? '今日花費（換算台幣）' : '本次旅程總花費（換算台幣）';
    els.summaryTotal.textContent = TL.formatTwd(totalTwd);
    els.summaryCount.textContent = scoped.length + ' 筆紀錄';

    // Category stacked bar
    els.catBarTrack.innerHTML = '';
    if (totalTwd > 0) {
      TL.CATEGORIES.forEach(function (cat) {
        var val = catTotals[cat.id] || 0;
        if (val <= 0) return;
        var pct = (val / totalTwd) * 100;
        var seg = document.createElement('div');
        seg.className = 'cat-bar-seg';
        seg.style.width = pct.toFixed(2) + '%';
        seg.style.background = cat.colorVar;
        seg.title = cat.label + ' ' + TL.formatTwd(val);
        els.catBarTrack.appendChild(seg);
      });
    }

    // Category chips
    var chipsHtml = '';
    TL.CATEGORIES.forEach(function (cat) {
      var val = catTotals[cat.id] || 0;
      var activeCls = filterCategory === cat.id ? ' active' : '';
      chipsHtml += '<button type="button" class="cat-chip' + activeCls + '" data-filter-cat="' + cat.id + '">' +
        '<span class="cat-dot" style="background:' + cat.colorVar + ';"></span>' +
        '<span>' + cat.label + '</span>' +
        '<span class="cat-chip-val tabular">' + TL.formatTwd(val) + '</span>' +
      '</button>';
    });
    els.catChips.innerHTML = chipsHtml;

    // Expense list (optionally filtered by category)
    var displayList = filterCategory
      ? scoped.filter(function (ex) { return ex.category === filterCategory; })
      : scoped;

    if (displayList.length === 0) {
      els.expenseGroups.innerHTML =
        '<div class="empty-state">' +
          '<div class="empty-state-icon">🧾</div>' +
          '<p class="empty-state-title">' + (filterCategory ? '此分類尚無花費紀錄' : (viewScope === 'today' ? '今天還沒有消費紀錄' : '尚無旅遊記帳明細')) + '</p>' +
          '<p class="empty-state-desc">點擊右下角 📷 拍攝發票自動辨識，或在匯率換算頁按「＋記一筆」快速記帳。</p>' +
        '</div>';
      return;
    }

    // Group by date
    var groupsMap = {};
    var dateOrder = [];
    displayList.forEach(function (ex) {
      var d = ex.date || '未知日期';
      if (!groupsMap[d]) {
        groupsMap[d] = { items: [], subtotal: 0 };
        dateOrder.push(d);
      }
      groupsMap[d].items.push(ex);
      groupsMap[d].subtotal += Number(ex.twdAmount) || 0;
    });

    var frag = document.createDocumentFragment();
    dateOrder.forEach(function (dateKey) {
      var g = groupsMap[dateKey];
      var section = document.createElement('section');

      var header = document.createElement('div');
      header.className = 'expense-group-header';
      header.innerHTML =
        '<span>' + TL.formatDateGroupLabel(dateKey) + '</span>' +
        '<span class="tabular">小計 ' + TL.formatTwd(g.subtotal) + '</span>';

      var list = document.createElement('div');
      list.className = 'expense-group-list';

      g.items.forEach(function (ex) {
        var cat = TL.getCategoryMeta(ex.category);
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'expense-item';
        btn.dataset.expenseId = ex.id;

        var origDisplay = TL.formatWithSymbol(ex.amount, ex.currency);
        var twdDisplay = '約 ' + TL.formatTwd(ex.twdAmount);
        var subText = cat.label + (ex.note ? ' · ' + ex.note : '');

        btn.innerHTML =
          '<div class="expense-cat-badge" style="color:' + cat.colorVar + ';">' + cat.icon + '</div>' +
          '<div class="expense-mid">' +
            '<div class="expense-merchant-row">' +
              '<span class="expense-merchant">' + escapeHtml(ex.merchant || '未命名消費') + '</span>' +
              (ex.receiptDataUrl ? '<span class="receipt-indicator">收據</span>' : '') +
              (ex.includeCardFee ? '<span class="fee-badge">刷卡+1.5%</span>' : '') +
            '</div>' +
            '<span class="expense-sub">' + escapeHtml(subText) + '</span>' +
          '</div>' +
          '<div class="expense-amounts">' +
            '<span class="expense-twd tabular">' + twdDisplay + '</span>' +
            '<span class="expense-orig tabular">' + escapeHtml(origDisplay) + '</span>' +
          '</div>';

        list.appendChild(btn);
      });

      section.appendChild(header);
      section.appendChild(list);
      frag.appendChild(section);
    });

    els.expenseGroups.innerHTML = '';
    els.expenseGroups.appendChild(frag);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Open Expense Modal (New or Edit)
  function openExpenseModal(opts) {
    opts = opts || {};
    editingId = opts.id || null;
    currentReceiptDataUrl = opts.receiptDataUrl || '';
    selectedCategory = opts.category || 'food';

    els.modalTitle.textContent = editingId ? '檢視與編輯紀錄' : (opts.isReceiptScan ? '確認發票紀錄' : '新增旅遊花費');
    els.inputMerchant.value = opts.merchant || '';
    els.inputDate.value = opts.date || TL.getTodayISO();
    var targetCurrency = opts.currency || (TL.Converter ? TL.Converter.getActiveCurrency() : 'TWD');
    populateCurrencySelect(targetCurrency);
    els.inputAmount.value = (opts.amount !== undefined && opts.amount !== '' && opts.amount !== 0) ? opts.amount : '';
    els.inputNote.value = opts.note || '';

    if (els.inputCardFee) {
      if (editingId) {
        // Backward-compatible default: old records without includeCardFee default to false
        els.inputCardFee.checked = !!opts.includeCardFee;
      } else if (typeof opts.includeCardFee === 'boolean') {
        els.inputCardFee.checked = opts.includeCardFee;
      } else {
        els.inputCardFee.checked = TL.Settings.getCardFeeEnabled() && targetCurrency !== 'TWD';
      }
    }

    renderCategorySelector();
    updateReceiptPreviewUI();
    updateTwdPreview();

    if (opts.bannerHtml) {
      setBanner(opts.bannerType || 'warn', opts.bannerHtml);
    } else {
      setBanner('', '');
    }

    els.deleteBtn.style.display = editingId ? 'inline-flex' : 'none';
    TL.UI.openModal('modal-expense');
  }

  // Handle selected receipt photo (camera or gallery)
  function handleReceiptFile(file, isReplacingInsideForm) {
    if (!file) return;
    TL.UI.closeModal('modal-scan-source');

    TL.compressReceiptImage(file, 960, 0.72).then(function (compressed) {
      var apiKey = TL.Settings.getApiKey();

      // If user is only attaching/replacing photo on an already-edited form, ask or just update thumbnail if editingId
      if (isReplacingInsideForm && editingId) {
        currentReceiptDataUrl = compressed.dataUrl;
        updateReceiptPreviewUI();
        TL.UI.toast('已更新發票照片');
        return;
      }

      // Offline or missing API Key fallback
      if (!apiKey) {
        openExpenseModal({
          isReceiptScan: true,
          receiptDataUrl: compressed.dataUrl,
          currency: TL.Converter ? TL.Converter.getActiveCurrency() : 'TWD',
          bannerType: 'warn',
          bannerHtml: '<span>尚未設定 Gemini API Key，已保留發票照片，請手動填寫明細。</span><button type="button" class="banner-link" id="btn-banner-open-settings">前往設定</button>'
        });
        return;
      }

      if (!navigator.onLine) {
        openExpenseModal({
          isReceiptScan: true,
          receiptDataUrl: compressed.dataUrl,
          currency: TL.Converter ? TL.Converter.getActiveCurrency() : 'TWD',
          bannerType: 'warn',
          bannerHtml: '<span>目前為離線狀態，已保留發票照片，請先手動記下來。</span>'
        });
        return;
      }

      // Online + API Key present -> Run Gemini Vision OCR
      els.ocrPreviewImg.src = compressed.dataUrl;
      els.ocrOverlay.classList.add('open');

      TL.recognizeReceiptWithGemini(compressed.base64, compressed.mimeType, apiKey)
        .then(function (result) {
          els.ocrOverlay.classList.remove('open');
          var currency = result.currency || (TL.Converter ? TL.Converter.getActiveCurrency() : 'TWD');
          openExpenseModal({
            isReceiptScan: true,
            receiptDataUrl: compressed.dataUrl,
            merchant: result.merchant,
            date: result.date || TL.getTodayISO(),
            currency: currency,
            amount: result.amount > 0 ? result.amount : '',
            category: result.category || 'other',
            note: result.note || '',
            bannerType: 'success',
            bannerHtml: '<span>✨ AI 已自動辨識發票內容，請確認金額與分類後儲存。</span>'
          });
        })
        .catch(function (err) {
          els.ocrOverlay.classList.remove('open');
          var msg = (err && err.message) ? err.message : '發票辨識失敗，已保留照片供手動輸入。';
          openExpenseModal({
            isReceiptScan: true,
            receiptDataUrl: compressed.dataUrl,
            currency: TL.Converter ? TL.Converter.getActiveCurrency() : 'TWD',
            bannerType: 'warn',
            bannerHtml: '<span>' + escapeHtml(msg) + '（已保留照片，可直接手動填寫）</span>'
          });
        });
    }).catch(function (err) {
      TL.UI.toast(err && err.message ? err.message : '圖片處理失敗');
    });
  }

  function saveCurrentExpense() {
    var merchant = els.inputMerchant.value.trim();
    var date = els.inputDate.value || TL.getTodayISO();
    var currency = els.inputCurrency.value || 'TWD';
    var amount = parseFloat(els.inputAmount.value);
    var note = els.inputNote.value.trim();

    if (!merchant) {
      TL.UI.toast('請輸入店家名稱或項目');
      els.inputMerchant.focus();
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      TL.UI.toast('請輸入有效的消費金額');
      els.inputAmount.focus();
      return;
    }

    var includeCardFee = currency !== 'TWD' && !!(els.inputCardFee && els.inputCardFee.checked);
    var rateUsed = TL.Rates.getEffectiveRate(currency);
    var twdAmount = Math.round(TL.Rates.toTwd(amount, currency, includeCardFee));
    var now = Date.now();
    var existing = editingId ? expenses.find(function (e) { return e.id === editingId; }) : null;

    var record = {
      id: editingId || ('exp_' + now + '_' + Math.random().toString(36).slice(2, 7)),
      merchant: merchant,
      date: date,
      currency: currency,
      amount: amount,
      twdAmount: twdAmount,
      includeCardFee: includeCardFee,
      rateUsed: rateUsed,
      category: selectedCategory,
      note: note,
      receiptDataUrl: currentReceiptDataUrl,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now
    };

    TL.DB.saveExpense(record).then(function () {
      TL.UI.closeModal('modal-expense');
      return TL.Expenses.reload();
    }).then(function () {
      TL.UI.toast(editingId ? '已更新記帳紀錄' : '已儲存一筆旅遊花費');
      // Switch to expenses tab if added from converter quick-log
      TL.UI.switchTab('expenses');
    }).catch(function () {
      TL.UI.toast('儲存失敗，請再試一次');
    });
  }

  function deleteCurrentExpense() {
    if (!editingId) return;
    if (!window.confirm('確定要刪除這筆消費紀錄嗎？')) return;

    TL.DB.deleteExpense(editingId).then(function () {
      TL.UI.closeModal('modal-expense');
      return TL.Expenses.reload();
    }).then(function () {
      TL.UI.toast('已刪除紀錄');
    });
  }

  function bindEvents() {
    var replacingPhoto = false;

    // Scope toggle (All trip vs Today)
    els.scopeAllBtn.addEventListener('click', function () {
      viewScope = 'all';
      els.scopeAllBtn.classList.add('active');
      els.scopeTodayBtn.classList.remove('active');
      renderSummaryAndList();
    });

    els.scopeTodayBtn.addEventListener('click', function () {
      viewScope = 'today';
      els.scopeTodayBtn.classList.add('active');
      els.scopeAllBtn.classList.remove('active');
      renderSummaryAndList();
    });

    // Category filter chips
    els.catChips.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-filter-cat]');
      if (!chip) return;
      var cid = chip.dataset.filterCat;
      filterCategory = (filterCategory === cid) ? null : cid;
      renderSummaryAndList();
    });

    // Click expense item to inspect / edit
    els.expenseGroups.addEventListener('click', function (e) {
      var item = e.target.closest('.expense-item');
      if (!item) return;
      var record = expenses.find(function (x) { return x.id === item.dataset.expenseId; });
      if (record) {
        openExpenseModal(record);
      }
    });

    // Bottom-right Camera FAB -> opens crisp choice sheet (Camera / Gallery / Manual)
    els.fabScan.addEventListener('click', function () {
      replacingPhoto = false;
      TL.UI.openModal('modal-scan-source');
    });

    // Secondary quick manual button
    els.fabManual.addEventListener('click', function () {
      openExpenseModal({
        currency: TL.Converter ? TL.Converter.getActiveCurrency() : 'TWD'
      });
    });

    // Scan source sheet buttons
    els.pickCameraBtn.addEventListener('click', function () {
      els.cameraInput.value = '';
      els.cameraInput.click();
    });

    els.pickGalleryBtn.addEventListener('click', function () {
      els.galleryInput.value = '';
      els.galleryInput.click();
    });

    els.pickManualBtn.addEventListener('click', function () {
      TL.UI.closeModal('modal-scan-source');
      openExpenseModal({
        currency: TL.Converter ? TL.Converter.getActiveCurrency() : 'TWD'
      });
    });

    // File input listeners
    els.cameraInput.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (file) handleReceiptFile(file, replacingPhoto);
    });

    els.galleryInput.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (file) handleReceiptFile(file, replacingPhoto);
    });

    // Inside expense modal: receipt actions
    els.receiptThumb.addEventListener('click', function () {
      if (currentReceiptDataUrl) {
        TL.UI.openLightbox(currentReceiptDataUrl);
      }
    });

    els.receiptChangeBtn.addEventListener('click', function () {
      replacingPhoto = true;
      els.galleryInput.value = '';
      els.galleryInput.click();
    });

    els.addReceiptBtn.addEventListener('click', function () {
      replacingPhoto = !!editingId;
      els.galleryInput.value = '';
      els.galleryInput.click();
    });

    els.receiptRemoveBtn.addEventListener('click', function () {
      currentReceiptDataUrl = '';
      updateReceiptPreviewUI();
    });

    // Banner link to settings
    els.banner.addEventListener('click', function (e) {
      if (e.target && e.target.id === 'btn-banner-open-settings') {
        TL.UI.closeModal('modal-expense');
        TL.UI.openSettings();
      }
    });

    // Category selector in modal
    els.catSelector.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-cat-opt]');
      if (!btn) return;
      selectedCategory = btn.dataset.catOpt;
      renderCategorySelector();
    });

    els.inputCurrency.addEventListener('change', updateTwdPreview);
    els.inputAmount.addEventListener('input', updateTwdPreview);
    if (els.inputCardFee) {
      els.inputCardFee.addEventListener('change', updateTwdPreview);
    }

    els.saveBtn.addEventListener('click', saveCurrentExpense);
    els.deleteBtn.addEventListener('click', deleteCurrentExpense);
  }

  TL.Expenses = {
    init: function () {
      cacheDom();
      bindEvents();
      return TL.DB.seedInitialExpensesIfNeeded().then(function () {
        return TL.Expenses.reload();
      });
    },

    reload: function () {
      return TL.DB.getAllExpenses().then(function (list) {
        expenses = list || [];
        renderSummaryAndList();
        return expenses;
      });
    },

    getAll: function () {
      return expenses.slice();
    },

    openNewExpenseModal: function (prefill) {
      openExpenseModal(prefill || {});
    }
  };
})(window.TripLedger);
