/* ==========================================================================
   旅途小帳本 — Tab 1: Multi-Currency Converter, Calculator Keypad & Drag Reorder
   ========================================================================== */

window.TripLedger = window.TripLedger || {};

(function (TL) {
  'use strict';

  var pinned = [];
  var activeCode = 'KRW';
  var expression = '15000';
  var isFreshValue = true; // Next digit tap replaces value; operator appends to it

  // Drag reorder state
  var dragState = null;

  var els = {};

  function cacheDom() {
    els.rateTime = document.getElementById('rate-updated-time');
    els.offlinePill = document.getElementById('offline-pill');
    els.refreshBtn = document.getElementById('btn-refresh-rates');
    els.manageBtn = document.getElementById('btn-manage-currencies');
    els.cardFeeBtn = document.getElementById('btn-toggle-card-fee');
    els.cardFeeHint = document.getElementById('fee-strip-hint');
    els.currencyList = document.getElementById('currency-list');
    els.calcActiveBadge = document.getElementById('calc-active-badge');
    els.calcExprText = document.getElementById('calc-expr-text');
    els.quickLogBtn = document.getElementById('btn-quick-log');
    els.keypad = document.getElementById('keypad-grid');

    // Manage currencies modal
    els.manageModal = document.getElementById('modal-manage-currencies');
    els.manageSearch = document.getElementById('currency-search-input');
    els.manageList = document.getElementById('manage-currency-list');
    els.addTwCommonBtn = document.getElementById('btn-add-tw-common');
  }

  function isCardFeeOn() {
    return TL.Settings.getCardFeeEnabled();
  }

  function renderCardFeeUI() {
    var on = isCardFeeOn();
    if (els.cardFeeBtn) {
      els.cardFeeBtn.classList.toggle('active', on);
      els.cardFeeBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (els.cardFeeHint) {
      els.cardFeeHint.textContent = on ? '已含海外刷卡 +1.5% 手續費' : '目前未加計刷卡手續費';
    }
    var settingsToggle = document.getElementById('settings-card-fee');
    if (settingsToggle) {
      settingsToggle.checked = on;
    }
  }

  function getActiveAmount() {
    return TL.evaluateExpression(expression);
  }

  function formatEditableNumber(num, code) {
    if (!Number.isFinite(num) || num === 0) return '0';
    var meta = TL.getCurrencyMeta(code);
    var dec = meta.decimals;
    if (dec === 0 && Math.abs(num) < 1) dec = 2;
    var factor = Math.pow(10, dec);
    var rounded = Math.round(num * factor) / factor;
    return String(rounded);
  }

  function renderRateStatus() {
    var rs = TL.Rates.getState();
    els.rateTime.textContent = rs.updatedAt
      ? ('更新 ' + TL.formatTimestamp(rs.updatedAt))
      : '預設基準匯率';

    var showOffline = !navigator.onLine || rs.isOfflineFallback;
    if (showOffline) {
      els.offlinePill.classList.remove('hidden');
    } else {
      els.offlinePill.classList.add('hidden');
    }
  }

  function renderExpressionBar() {
    var meta = TL.getCurrencyMeta(activeCode);
    var feeOn = isCardFeeOn();
    els.calcActiveBadge.textContent = meta.flag + ' ' + activeCode;
    var hasOp = /[+−×÷]/.test(expression);
    var evaluated = getActiveAmount();
    if (hasOp) {
      els.calcExprText.textContent = TL.formatDisplayExpression(expression) + ' = ' + TL.formatAmount(evaluated, activeCode);
    } else {
      els.calcExprText.textContent = TL.Rates.getUnitTwdLabel(activeCode, feeOn);
    }
  }

  function renderCurrencyList() {
    var activeVal = getActiveAmount();
    var feeOn = isCardFeeOn();
    var frag = document.createDocumentFragment();

    pinned.forEach(function (code) {
      var meta = TL.getCurrencyMeta(code);
      var isActive = code === activeCode;
      var val = isActive ? activeVal : TL.Rates.convert(activeVal, activeCode, code, feeOn);
      var formattedNum = TL.formatAmount(val, code);
      var hasCustom = TL.Rates.hasCustomRate(code);
      var showFeeTag = feeOn && code === 'TWD' && activeCode !== 'TWD';

      var row = document.createElement('div');
      row.className = 'currency-row' + (isActive ? ' active' : '');
      row.dataset.code = code;
      row.setAttribute('role', 'button');
      row.setAttribute('tabindex', '0');
      row.setAttribute('aria-label', meta.name + ' ' + code + ' ' + formattedNum);

      // Drag handle
      var handle = document.createElement('div');
      handle.className = 'drag-handle';
      handle.title = '拖曳調整順序';
      handle.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="4" r="1.3"/><circle cx="10.5" cy="4" r="1.3"/><circle cx="5.5" cy="8" r="1.3"/><circle cx="10.5" cy="8" r="1.3"/><circle cx="5.5" cy="12" r="1.3"/><circle cx="10.5" cy="12" r="1.3"/></svg>';

      var flag = document.createElement('span');
      flag.className = 'currency-flag';
      flag.textContent = meta.flag;

      var info = document.createElement('div');
      info.className = 'currency-info';
      info.innerHTML =
        '<div class="currency-code-line">' +
          '<span class="currency-code">' + code + '</span>' +
          (hasCustom ? '<span class="custom-rate-tag">自訂</span>' : '') +
          (showFeeTag ? '<span class="fee-badge">+1.5%</span>' : '') +
        '</div>' +
        '<span class="currency-name">' + meta.name + '</span>';

      var right = document.createElement('div');
      right.className = 'currency-right';

      var amountWrap = document.createElement('div');
      amountWrap.className = 'currency-amount-wrap';

      var amountBtn = document.createElement('button');
      amountBtn.type = 'button';
      amountBtn.className = 'currency-amount-btn tabular';
      amountBtn.dataset.copyValue = formattedNum.replace(/,/g, '');
      amountBtn.dataset.copyLabel = meta.symbol + formattedNum;
      amountBtn.title = '點擊複製金額';
      // Show live raw trailing dot or trailing zero when actively typing decimals
      if (isActive && !/[+−×÷]/.test(expression) && (expression.endsWith('.') || /\.\d*0$/.test(expression))) {
        var parts = expression.split('.');
        var intPart = parts[0] ? parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '0';
        amountBtn.textContent = intPart + '.' + (parts[1] || '');
      } else {
        amountBtn.textContent = formattedNum;
      }

      var subRate = document.createElement('span');
      subRate.className = 'currency-subrate tabular';
      if (code === activeCode) {
        subRate.textContent = TL.Rates.getUnitTwdLabel(code, feeOn);
      } else {
        var oneActiveInCode = TL.Rates.convert(1, activeCode, code, feeOn);
        var prec = oneActiveInCode >= 10 ? 2 : (oneActiveInCode >= 1 ? 3 : 4);
        subRate.textContent = '1 ' + activeCode + ' = ' + oneActiveInCode.toFixed(prec) + ' ' + code;
      }

      amountWrap.appendChild(amountBtn);
      amountWrap.appendChild(subRate);

      var logBtn = document.createElement('button');
      logBtn.type = 'button';
      logBtn.className = 'row-log-btn';
      logBtn.dataset.logCode = code;
      logBtn.title = '帶入此幣別記帳';
      logBtn.setAttribute('aria-label', '以 ' + meta.name + ' 記一筆');
      logBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';

      right.appendChild(amountWrap);
      right.appendChild(logBtn);

      row.appendChild(handle);
      row.appendChild(flag);
      row.appendChild(info);
      row.appendChild(right);

      frag.appendChild(row);
    });

    els.currencyList.innerHTML = '';
    els.currencyList.appendChild(frag);
    renderExpressionBar();
  }

  function selectCurrency(code) {
    if (code === activeCode) return;
    var currentVal = getActiveAmount();
    var converted = TL.Rates.convert(currentVal, activeCode, code, isCardFeeOn());
    activeCode = code;
    TL.Settings.setActiveCurrency(code);
    expression = formatEditableNumber(converted, code);
    isFreshValue = true;
    renderCurrencyList();
  }

  function copyAmountText(valueStr, displayStr) {
    var text = valueStr || '0';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        TL.UI.toast('已複製 ' + displayStr);
      }).catch(function () {
        fallbackCopy(text, displayStr);
      });
    } else {
      fallbackCopy(text, displayStr);
    }
  }

  function fallbackCopy(text, displayStr) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      TL.UI.toast('已複製 ' + displayStr);
    } catch (e) {
      TL.UI.toast('複製失敗');
    }
    document.body.removeChild(ta);
  }

  // Keypad Input Handler
  function handleKey(key) {
    if (key === 'C') {
      expression = '0';
      isFreshValue = true;
      renderCurrencyList();
      return;
    }

    if (key === 'BACK') {
      isFreshValue = false;
      if (expression.length <= 1) {
        expression = '0';
        isFreshValue = true;
      } else {
        expression = expression.slice(0, -1);
      }
      renderCurrencyList();
      return;
    }

    if (key === '=') {
      var res = getActiveAmount();
      expression = formatEditableNumber(res, activeCode);
      isFreshValue = true;
      renderCurrencyList();
      return;
    }

    var isOp = key === '+' || key === '−' || key === '×' || key === '÷';
    if (isOp) {
      isFreshValue = false;
      if (/[+−×÷]$/.test(expression)) {
        expression = expression.slice(0, -1) + key;
      } else if (expression.endsWith('.')) {
        expression = expression.slice(0, -1) + key;
      } else {
        expression += key;
      }
      renderCurrencyList();
      return;
    }

    if (key === '.') {
      if (isFreshValue) {
        expression = '0.';
        isFreshValue = false;
      } else {
        var lastSeg = expression.split(/[+−×÷]/).pop() || '';
        if (lastSeg.indexOf('.') >= 0) return;
        if (lastSeg === '') {
          expression += '0.';
        } else {
          expression += '.';
        }
      }
      renderCurrencyList();
      return;
    }

    // Digits 0-9 or 00
    if (/^\d+$/.test(key)) {
      if (expression.length >= 24 && !isFreshValue) return;
      if (isFreshValue || expression === '0') {
        expression = (key === '00' || key === '0') ? '0' : key;
        isFreshValue = expression === '0';
      } else {
        var currentSeg = expression.split(/[+−×÷]/).pop() || '';
        if (currentSeg === '0') {
          expression = expression.slice(0, -1) + (key === '00' ? '0' : key);
        } else {
          expression += key;
        }
      }
      renderCurrencyList();
    }
  }

  // Long-press & Handle Drag-and-Drop Reordering
  function setupDragReorder() {
    var listEl = els.currencyList;
    var holdTimer = null;
    var startY = 0;
    var startX = 0;
    var activeRow = null;
    var dragging = false;
    var pointerId = null;

    function clearHoldTimer() {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
    }

    function beginDrag(row, e) {
      dragging = true;
      activeRow = row;
      row.classList.add('dragging');
      if (navigator.vibrate) {
        try { navigator.vibrate(15); } catch (err) {}
      }
      try {
        row.setPointerCapture(e.pointerId);
      } catch (err) {}
      dragState = { moved: false };
    }

    function endDrag() {
      clearHoldTimer();
      if (!dragging || !activeRow) return;
      activeRow.classList.remove('dragging');

      // Read new order from DOM
      var newOrder = Array.prototype.map.call(
        listEl.querySelectorAll('.currency-row'),
        function (el) { return el.dataset.code; }
      );
      if (newOrder.length === pinned.length) {
        pinned = newOrder;
        TL.Settings.setPinnedCurrencies(pinned);
      }

      dragging = false;
      activeRow = null;
      pointerId = null;
      setTimeout(function () { dragState = null; }, 80);
    }

    listEl.addEventListener('pointerdown', function (e) {
      var row = e.target.closest('.currency-row');
      if (!row) return;
      // Ignore presses on copy amount button or log button
      if (e.target.closest('.currency-amount-btn') || e.target.closest('.row-log-btn')) return;

      startY = e.clientY;
      startX = e.clientX;
      pointerId = e.pointerId;
      var isHandle = !!e.target.closest('.drag-handle');

      if (isHandle) {
        e.preventDefault();
        beginDrag(row, e);
      } else {
        clearHoldTimer();
        holdTimer = setTimeout(function () {
          beginDrag(row, e);
        }, 280);
      }
    });

    listEl.addEventListener('pointermove', function (e) {
      if (holdTimer && !dragging) {
        if (Math.abs(e.clientY - startY) > 10 || Math.abs(e.clientX - startX) > 10) {
          clearHoldTimer();
        }
        return;
      }
      if (!dragging || !activeRow || e.pointerId !== pointerId) return;
      e.preventDefault();

      var rows = Array.prototype.slice.call(listEl.querySelectorAll('.currency-row'));
      for (var i = 0; i < rows.length; i++) {
        var target = rows[i];
        if (target === activeRow) continue;
        var rect = target.getBoundingClientRect();
        var midY = rect.top + rect.height / 2;
        if (e.clientY < midY && target.compareDocumentPosition(activeRow) & Node.DOCUMENT_POSITION_FOLLOWING) {
          listEl.insertBefore(activeRow, target);
          if (dragState) dragState.moved = true;
          break;
        } else if (e.clientY > midY && target.compareDocumentPosition(activeRow) & Node.DOCUMENT_POSITION_PRECEDING) {
          listEl.insertBefore(activeRow, target.nextSibling);
          if (dragState) dragState.moved = true;
          break;
        }
      }
    });

    listEl.addEventListener('pointerup', endDrag);
    listEl.addEventListener('pointercancel', endDrag);
  }

  // Manage Currencies Modal
  function renderManageList(query) {
    var q = (query || '').trim().toLowerCase();
    var filtered = TL.CURRENCIES.filter(function (c) {
      if (!q) return true;
      return c.code.toLowerCase().indexOf(q) >= 0 ||
        c.name.toLowerCase().indexOf(q) >= 0 ||
        c.en.toLowerCase().indexOf(q) >= 0;
    });

    var twSet = TL.TAIWAN_COMMON_CURRENCIES || [];
    var frag = document.createDocumentFragment();
    filtered.forEach(function (c) {
      var isPinned = pinned.indexOf(c.code) >= 0;
      var isTwCommon = twSet.indexOf(c.code) >= 0;
      var item = document.createElement('div');
      item.className = 'manage-currency-item';
      item.innerHTML =
        '<div class="manage-currency-left">' +
          '<span style="font-size:1.4rem;line-height:1;">' + c.flag + '</span>' +
          '<div>' +
            '<div style="font-weight:700;font-size:0.9rem;">' +
              c.code + ' · ' + c.name +
              (isTwCommon ? '<span class="tw-common-badge">台灣常用</span>' : '') +
            '</div>' +
            '<div style="font-size:0.74rem;color:var(--text-secondary);">' + TL.Rates.getUnitTwdLabel(c.code, isCardFeeOn()) + '</div>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="toggle-pill ' + (isPinned ? 'pinned' : '') + '" data-toggle-code="' + c.code + '">' +
          (isPinned ? '已釘選' : '＋加入') +
        '</button>';
      frag.appendChild(item);
    });

    els.manageList.innerHTML = '';
    if (filtered.length === 0) {
      els.manageList.innerHTML = '<div class="empty-state" style="padding:24px;"><p class="empty-state-desc">找不到符合的貨幣</p></div>';
    } else {
      els.manageList.appendChild(frag);
    }
  }

  function addTaiwanCommonCurrencies() {
    var twList = ['TWD', 'JPY', 'KRW', 'USD', 'HKD', 'CNY', 'THB', 'SGD', 'MYR', 'EUR', 'VND', 'AUD'];
    var added = 0;
    twList.forEach(function (code) {
      if (pinned.indexOf(code) < 0) {
        pinned.push(code);
        added++;
      }
    });
    if (added === 0) {
      TL.UI.toast('已包含全部台灣常用幣別');
      return;
    }
    TL.Settings.setPinnedCurrencies(pinned);
    renderManageList(els.manageSearch.value);
    renderCurrencyList();
    TL.UI.toast('已補齊 ' + added + ' 種台灣常用幣別');
  }

  function togglePinnedCurrency(code) {
    var idx = pinned.indexOf(code);
    if (idx >= 0) {
      if (pinned.length <= 2) {
        TL.UI.toast('至少需保留 2 種貨幣');
        return;
      }
      pinned.splice(idx, 1);
      if (activeCode === code) {
        activeCode = pinned[0];
        TL.Settings.setActiveCurrency(activeCode);
      }
    } else {
      pinned.push(code);
    }
    TL.Settings.setPinnedCurrencies(pinned);
    renderManageList(els.manageSearch.value);
    renderCurrencyList();
  }

  function bindEvents() {
    // 1.5% Credit Card Fee quick toggle
    if (els.cardFeeBtn) {
      els.cardFeeBtn.addEventListener('click', function () {
        var next = !isCardFeeOn();
        TL.Settings.setCardFeeEnabled(next);
        renderCardFeeUI();
        renderCurrencyList();
        TL.UI.toast(next ? '已開啟 1.5% 海外刷卡手續費' : '已關閉 1.5% 刷卡手續費');
      });
    }

    // Currency list clicks: copy amount, quick-log expense, or switch active currency
    els.currencyList.addEventListener('click', function (e) {
      if (dragState && dragState.moved) return;

      var copyBtn = e.target.closest('.currency-amount-btn');
      if (copyBtn) {
        e.stopPropagation();
        copyAmountText(copyBtn.dataset.copyValue, copyBtn.dataset.copyLabel);
        return;
      }

      var logBtn = e.target.closest('.row-log-btn');
      if (logBtn) {
        e.stopPropagation();
        var code = logBtn.dataset.logCode;
        var val = code === activeCode
          ? getActiveAmount()
          : TL.Rates.convert(getActiveAmount(), activeCode, code, isCardFeeOn());
        var cleanAmt = parseFloat(formatEditableNumber(val, code));
        if (TL.Expenses) {
          TL.Expenses.openNewExpenseModal({
            currency: code,
            amount: cleanAmt > 0 ? cleanAmt : '',
            includeCardFee: isCardFeeOn() && code !== 'TWD'
          });
        }
        return;
      }

      var row = e.target.closest('.currency-row');
      if (row && !e.target.closest('.drag-handle')) {
        selectCurrency(row.dataset.code);
      }
    });

    // Primary "+記一筆" CTA above keypad
    els.quickLogBtn.addEventListener('click', function () {
      var val = getActiveAmount();
      var cleanAmt = parseFloat(formatEditableNumber(val, activeCode));
      if (TL.Expenses) {
        TL.Expenses.openNewExpenseModal({
          currency: activeCode,
          amount: cleanAmt > 0 ? cleanAmt : '',
          includeCardFee: isCardFeeOn() && activeCode !== 'TWD'
        });
      }
    });

    // Keypad clicks
    els.keypad.addEventListener('click', function (e) {
      var btn = e.target.closest('.key-btn');
      if (!btn) return;
      handleKey(btn.dataset.key);
    });

    // Physical keyboard support when converter tab is active & no modal open
    document.addEventListener('keydown', function (e) {
      if (!document.getElementById('tab-converter').classList.contains('active')) return;
      if (document.querySelector('.modal-backdrop.open')) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;

      if (e.key >= '0' && e.key <= '9') { e.preventDefault(); handleKey(e.key); }
      else if (e.key === '.') { e.preventDefault(); handleKey('.'); }
      else if (e.key === '+') { e.preventDefault(); handleKey('+'); }
      else if (e.key === '-') { e.preventDefault(); handleKey('−'); }
      else if (e.key === '*') { e.preventDefault(); handleKey('×'); }
      else if (e.key === '/') { e.preventDefault(); handleKey('÷'); }
      else if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); handleKey('='); }
      else if (e.key === 'Backspace') { e.preventDefault(); handleKey('BACK'); }
      else if (e.key === 'Escape' || e.key === 'c' || e.key === 'C') { e.preventDefault(); handleKey('C'); }
    });

    // Refresh rates button
    els.refreshBtn.addEventListener('click', function () {
      TL.Converter.refreshRates(true);
    });

    // Manage currencies modal
    els.manageBtn.addEventListener('click', function () {
      els.manageSearch.value = '';
      renderManageList('');
      TL.UI.openModal('modal-manage-currencies');
    });

    if (els.addTwCommonBtn) {
      els.addTwCommonBtn.addEventListener('click', addTaiwanCommonCurrencies);
    }

    els.manageSearch.addEventListener('input', function () {
      renderManageList(els.manageSearch.value);
    });

    els.manageList.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-toggle-code]');
      if (!btn) return;
      togglePinnedCurrency(btn.dataset.toggleCode);
    });

    setupDragReorder();
  }

  TL.Converter = {
    init: function () {
      cacheDom();
      pinned = TL.Settings.getPinnedCurrencies();
      activeCode = TL.Settings.getActiveCurrency();
      if (pinned.indexOf(activeCode) < 0) {
        activeCode = pinned[0] || 'TWD';
      }
      // Sensible initial preview amount for active currency
      expression = activeCode === 'KRW' ? '15000' : (activeCode === 'JPY' ? '2000' : '1000');
      isFreshValue = true;

      bindEvents();
      renderCardFeeUI();
      renderRateStatus();
      renderCurrencyList();
    },

    syncCardFeeUI: function () {
      renderCardFeeUI();
      renderCurrencyList();
    },

    reloadFromSettings: function () {
      pinned = TL.Settings.getPinnedCurrencies();
      if (pinned.indexOf(activeCode) < 0) {
        activeCode = pinned[0] || 'TWD';
      }
      renderCardFeeUI();
      renderRateStatus();
      renderCurrencyList();
    },

    getActiveCurrency: function () {
      return activeCode;
    },

    refreshRates: function (showToast) {
      if (els.refreshBtn.classList.contains('spinning')) return;
      els.refreshBtn.classList.add('spinning');
      TL.Rates.fetchLatest().then(function (result) {
        els.refreshBtn.classList.remove('spinning');
        renderRateStatus();
        renderCurrencyList();
        if (showToast) {
          if (result.ok) {
            TL.UI.toast('已更新最新即時匯率');
          } else if (result.offline) {
            TL.UI.toast('目前離線，持續使用快取匯率');
          } else {
            TL.UI.toast('匯率更新失敗，使用上次快取');
          }
        }
      });
    }
  };
})(window.TripLedger);
