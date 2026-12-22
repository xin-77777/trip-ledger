/* ==========================================================================
   旅途小帳本 — App Shell, Navigation, Theme, Settings, Backup & PWA Registration
   ========================================================================== */

window.TripLedger = window.TripLedger || {};

(function (TL) {
  'use strict';

  var toastTimer = null;

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#111214' : '#0F766E');
    }
    var lightBtn = document.getElementById('btn-theme-light');
    var darkBtn = document.getElementById('btn-theme-dark');
    if (lightBtn && darkBtn) {
      lightBtn.classList.toggle('active', theme === 'light');
      darkBtn.classList.toggle('active', theme === 'dark');
    }
  }

  function applyFontSize(isLarge) {
    var enabled = !!isLarge;
    if (enabled) {
      document.documentElement.setAttribute('data-font-size', 'large');
    } else {
      document.documentElement.removeAttribute('data-font-size');
    }
    var quickBtn = document.getElementById('btn-quick-font');
    if (quickBtn) {
      quickBtn.classList.toggle('active', enabled);
      quickBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      quickBtn.textContent = enabled ? 'Aa 大字' : 'Aa 放大';
    }
    var normalBtn = document.getElementById('btn-font-normal');
    var largeBtn = document.getElementById('btn-font-large');
    if (normalBtn && largeBtn) {
      normalBtn.classList.toggle('active', !enabled);
      largeBtn.classList.toggle('active', enabled);
    }
  }

  function renderCustomRatesSection() {
    var container = document.getElementById('custom-rates-list');
    var pinned = TL.Settings.getPinnedCurrencies().filter(function (c) { return c !== 'TWD'; });
    var customMap = TL.Settings.getCustomRates();

    var html = '';
    pinned.forEach(function (code) {
      var meta = TL.getCurrencyMeta(code);
      var market = TL.Rates.getMarketRate(code);
      var currentCustom = customMap[code] ? String(customMap[code]) : '';
      var placeholder = '即時 ' + (market >= 10 ? market.toFixed(2) : market.toFixed(4));

      html +=
        '<div class="custom-rate-row">' +
          '<span class="custom-rate-code">' + meta.flag + ' ' + code + '</span>' +
          '<input type="number" step="any" min="0" inputmode="decimal" class="input-control tabular" ' +
            'data-custom-rate-code="' + code + '" value="' + currentCustom + '" placeholder="' + placeholder + '">' +
        '</div>';
    });

    container.innerHTML = html;
  }

  function saveCustomRatesFromModal() {
    var inputs = document.querySelectorAll('[data-custom-rate-code]');
    var nextMap = Object.assign({}, TL.Settings.getCustomRates());
    inputs.forEach(function (inp) {
      var code = inp.dataset.customRateCode;
      var val = parseFloat(inp.value);
      if (Number.isFinite(val) && val > 0) {
        nextMap[code] = val;
      } else {
        delete nextMap[code];
      }
    });
    TL.Settings.setCustomRates(nextMap);
    TL.Converter.reloadFromSettings();
  }

  // Global UI helpers
  TL.UI = {
    toast: function (message) {
      var el = document.getElementById('toast');
      if (!el) return;
      el.textContent = message;
      el.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        el.classList.remove('show');
      }, 2200);
    },

    openModal: function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.add('open');
    },

    closeModal: function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.remove('open');
    },

    openLightbox: function (src) {
      var lb = document.getElementById('image-lightbox');
      var img = document.getElementById('lightbox-img');
      if (!lb || !img) return;
      img.src = src;
      lb.classList.add('open');
    },

    switchTab: function (tabName) {
      var panels = document.querySelectorAll('.tab-panel');
      panels.forEach(function (p) {
        p.classList.toggle('active', p.id === 'tab-' + tabName);
      });
      var navItems = document.querySelectorAll('.nav-item');
      navItems.forEach(function (n) {
        var active = n.dataset.tab === tabName;
        n.classList.toggle('active', active);
        n.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    },

    openSettings: function () {
      var apiInput = document.getElementById('settings-api-key');
      apiInput.value = TL.Settings.getApiKey();
      apiInput.type = 'password';
      document.getElementById('btn-toggle-key-vis').textContent = '顯示';
      var cardFeeCheckbox = document.getElementById('settings-card-fee');
      if (cardFeeCheckbox) {
        cardFeeCheckbox.checked = TL.Settings.getCardFeeEnabled();
      }
      applyFontSize(TL.Settings.getLargeFont());
      renderCustomRatesSection();
      TL.UI.openModal('modal-settings');
    }
  };

  function bindGlobalEvents() {
    // Bottom navigation
    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        TL.UI.switchTab(btn.dataset.tab);
      });
    });

    // Header quick font size toggle
    var quickFontBtn = document.getElementById('btn-quick-font');
    if (quickFontBtn) {
      quickFontBtn.addEventListener('click', function () {
        var next = !TL.Settings.getLargeFont();
        TL.Settings.setLargeFont(next);
        applyFontSize(next);
        TL.UI.toast(next ? '已切換為大字體模式' : '已恢復標準字體');
      });
    }

    // Settings open
    document.getElementById('btn-open-settings').addEventListener('click', function () {
      TL.UI.openSettings();
    });

    // Modal backdrop & close buttons
    document.querySelectorAll('.modal-backdrop').forEach(function (backdrop) {
      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop) {
          backdrop.classList.remove('open');
        }
      });
    });

    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        TL.UI.closeModal(btn.dataset.closeModal);
      });
    });

    // Lightbox close
    var lightbox = document.getElementById('image-lightbox');
    lightbox.addEventListener('click', function (e) {
      if (e.target === lightbox || e.target.id === 'btn-close-lightbox') {
        lightbox.classList.remove('open');
      }
    });

    // Theme toggles in settings
    document.getElementById('btn-theme-light').addEventListener('click', function () {
      TL.Settings.setTheme('light');
      applyTheme('light');
    });
    document.getElementById('btn-theme-dark').addEventListener('click', function () {
      TL.Settings.setTheme('dark');
      applyTheme('dark');
    });

    // Font size toggles in settings
    var fontNormalBtn = document.getElementById('btn-font-normal');
    var fontLargeBtn = document.getElementById('btn-font-large');
    if (fontNormalBtn && fontLargeBtn) {
      fontNormalBtn.addEventListener('click', function () {
        TL.Settings.setLargeFont(false);
        applyFontSize(false);
      });
      fontLargeBtn.addEventListener('click', function () {
        TL.Settings.setLargeFont(true);
        applyFontSize(true);
      });
    }

    // Card fee toggle in settings (instant sync with Tab 1)
    var settingsCardFee = document.getElementById('settings-card-fee');
    if (settingsCardFee) {
      settingsCardFee.addEventListener('change', function () {
        TL.Settings.setCardFeeEnabled(settingsCardFee.checked);
        if (TL.Converter && TL.Converter.syncCardFeeUI) {
          TL.Converter.syncCardFeeUI();
        }
      });
    }

    // Gemini API Key visibility toggle & save
    var apiInput = document.getElementById('settings-api-key');
    var toggleVisBtn = document.getElementById('btn-toggle-key-vis');
    toggleVisBtn.addEventListener('click', function () {
      if (apiInput.type === 'password') {
        apiInput.type = 'text';
        toggleVisBtn.textContent = '隱藏';
      } else {
        apiInput.type = 'password';
        toggleVisBtn.textContent = '顯示';
      }
    });

    document.getElementById('btn-save-settings').addEventListener('click', function () {
      TL.Settings.setApiKey(apiInput.value);
      saveCustomRatesFromModal();
      TL.UI.closeModal('modal-settings');
      TL.UI.toast('已儲存設定');
    });

    // Reset custom rates
    document.getElementById('btn-reset-custom-rates').addEventListener('click', function () {
      TL.Settings.setCustomRates({});
      renderCustomRatesSection();
      TL.Converter.reloadFromSettings();
      TL.UI.toast('已重設為即時匯率');
    });

    // CSV Export
    document.getElementById('btn-export-csv').addEventListener('click', function () {
      var list = TL.Expenses.getAll();
      if (list.length === 0) {
        TL.UI.toast('目前沒有記帳資料可匯出');
        return;
      }
      TL.Backup.exportCSV(list);
      TL.UI.toast('已匯出 Excel CSV 檔案');
    });

    // JSON Backup Export
    document.getElementById('btn-export-json').addEventListener('click', function () {
      var list = TL.Expenses.getAll();
      TL.Backup.exportJSON(list);
      TL.UI.toast('已匯出 JSON 完整備份');
    });

    // JSON Restore Import
    var importInput = document.getElementById('import-json-input');
    document.getElementById('btn-import-json').addEventListener('click', function () {
      importInput.value = '';
      importInput.click();
    });

    importInput.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      if (!window.confirm('匯入備份將會取代目前的記帳紀錄與釘選貨幣設定，確定要繼續嗎？')) {
        return;
      }
      TL.Backup.importJSONFile(file).then(function (count) {
        applyTheme(TL.Settings.getTheme());
        applyFontSize(TL.Settings.getLargeFont());
        TL.Converter.reloadFromSettings();
        return TL.Expenses.reload().then(function () {
          renderCustomRatesSection();
          TL.UI.toast('已成功還原 ' + count + ' 筆記帳紀錄');
        });
      }).catch(function (err) {
        TL.UI.toast(err && err.message ? err.message : '還原失敗');
      });
    });

    // Online / Offline events
    window.addEventListener('online', function () {
      TL.Converter.refreshRates(false);
      TL.UI.toast('網路已恢復，正在更新匯率');
    });
    window.addEventListener('offline', function () {
      TL.Rates.getState().isOfflineFallback = true;
      TL.Converter.reloadFromSettings();
      TL.UI.toast('已切換至離線模式');
    });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    var isSecure = location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1';
    if (!isSecure) return;

    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').then(function (reg) {
        if (reg && reg.update) {
          reg.update().catch(function () {});
        }
      }).catch(function (err) {
        console.warn('ServiceWorker registration failed:', err);
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    applyTheme(TL.Settings.getTheme());
    applyFontSize(TL.Settings.getLargeFont());
    TL.Converter.init();
    TL.Expenses.init();
    bindGlobalEvents();
    registerServiceWorker();

    // Auto-fetch fresh exchange rates on startup if online
    if (navigator.onLine) {
      TL.Converter.refreshRates(false);
    }
  });
})(window.TripLedger);
