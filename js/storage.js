/* ==========================================================================
   旅途小帳本 — Local Storage (Settings & Rates) + IndexedDB (Expenses & Receipts)
   ========================================================================== */

window.TripLedger = window.TripLedger || {};

(function (TL) {
  'use strict';

  var DB_NAME = 'TripLedgerDB';
  var DB_VERSION = 1;
  var STORE_EXPENSES = 'expenses';
  var LS_FALLBACK_EXPENSES = 'tl_expenses_fallback_v1';

  var KEYS = {
    THEME: 'tl_theme_v1',
    API_KEY: 'tl_gemini_api_key_v1',
    PINNED: 'tl_pinned_currencies_v1',
    ACTIVE_CURRENCY: 'tl_active_currency_v1',
    RATES_CACHE: 'tl_rates_cache_v1',
    CUSTOM_RATES: 'tl_custom_rates_v1',
    SEEDED: 'tl_seeded_v1',
    LARGE_FONT: 'tl_large_font_v1',
    CARD_FEE: 'tl_card_fee_v1'
  };

  var dbInstance = null;

  function safeLsGet(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function safeLsSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.warn('localStorage write failed:', e);
    }
  }

  // Settings API (localStorage)
  TL.Settings = {
    getTheme: function () {
      var saved = safeLsGet(KEYS.THEME, null);
      if (saved === 'light' || saved === 'dark') return saved;
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
      return 'light';
    },
    setTheme: function (theme) {
      safeLsSet(KEYS.THEME, theme);
    },
    getLargeFont: function () {
      return !!safeLsGet(KEYS.LARGE_FONT, false);
    },
    setLargeFont: function (enabled) {
      safeLsSet(KEYS.LARGE_FONT, !!enabled);
    },
    getCardFeeEnabled: function () {
      return !!safeLsGet(KEYS.CARD_FEE, false);
    },
    setCardFeeEnabled: function (enabled) {
      safeLsSet(KEYS.CARD_FEE, !!enabled);
    },
    getApiKey: function () {
      return safeLsGet(KEYS.API_KEY, '') || '';
    },
    setApiKey: function (key) {
      safeLsSet(KEYS.API_KEY, (key || '').trim());
    },
    getPinnedCurrencies: function () {
      var list = safeLsGet(KEYS.PINNED, null);
      if (Array.isArray(list) && list.length > 0) return list;
      return TL.DEFAULT_PINNED.slice();
    },
    setPinnedCurrencies: function (list) {
      safeLsSet(KEYS.PINNED, list);
    },
    getActiveCurrency: function () {
      return safeLsGet(KEYS.ACTIVE_CURRENCY, 'KRW') || 'TWD';
    },
    setActiveCurrency: function (code) {
      safeLsSet(KEYS.ACTIVE_CURRENCY, code);
    },
    getRatesCache: function () {
      return safeLsGet(KEYS.RATES_CACHE, null);
    },
    setRatesCache: function (cache) {
      safeLsSet(KEYS.RATES_CACHE, cache);
    },
    getCustomRates: function () {
      return safeLsGet(KEYS.CUSTOM_RATES, {}) || {};
    },
    setCustomRates: function (map) {
      safeLsSet(KEYS.CUSTOM_RATES, map || {});
    },
    isSeeded: function () {
      return !!safeLsGet(KEYS.SEEDED, false);
    },
    markSeeded: function () {
      safeLsSet(KEYS.SEEDED, true);
    }
  };

  // IndexedDB wrapper for expenses & receipt thumbnails
  function openDB() {
    return new Promise(function (resolve, reject) {
      if (dbInstance) {
        resolve(dbInstance);
        return;
      }
      if (!window.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (event) {
        var db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_EXPENSES)) {
          var store = db.createObjectStore(STORE_EXPENSES, { keyPath: 'id' });
          store.createIndex('date', 'date', { unique: false });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = function (event) {
        dbInstance = event.target.result;
        resolve(dbInstance);
      };
      req.onerror = function (event) {
        reject(event.target.error || new Error('IndexedDB open failed'));
      };
    });
  }

  function generateSampleReceiptDataUrl() {
    try {
      var canvas = document.createElement('canvas');
      canvas.width = 360;
      canvas.height = 480;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FAF9F5';
      ctx.fillRect(0, 0, 360, 480);

      // Subtle receipt border
      ctx.strokeStyle = '#E2DFD7';
      ctx.lineWidth = 2;
      ctx.strokeRect(14, 14, 332, 452);

      ctx.fillStyle = '#1F2937';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('왕비집 명동본점', 180, 58);

      ctx.font = '13px sans-serif';
      ctx.fillStyle = '#6B7280';
      ctx.fillText('WANG BI JIB · MYEONGDONG SEOUL', 180, 82);
      ctx.fillText(TL.getTodayISO() + '  19:24', 180, 106);

      ctx.strokeStyle = '#D1D5DB';
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(32, 128);
      ctx.lineTo(328, 128);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#1F2937';
      ctx.font = '15px sans-serif';
      ctx.fillText('한우 양념갈비 (韓牛烤肉) x2', 34, 168);
      ctx.fillText('냉면 (冷麵) x1', 34, 204);
      ctx.fillText('음료 (飲品) x2', 34, 240);

      ctx.textAlign = 'right';
      ctx.fillText('36,000', 326, 168);
      ctx.fillText('8,000', 326, 204);
      ctx.fillText('4,000', 326, 240);

      ctx.strokeStyle = '#D1D5DB';
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(32, 272);
      ctx.lineTo(328, 272);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.font = 'bold 18px sans-serif';
      ctx.fillStyle = '#0F766E';
      ctx.textAlign = 'left';
      ctx.fillText('합계 TOTAL (KRW)', 34, 314);
      ctx.textAlign = 'right';
      ctx.fillText('₩48,000', 326, 314);

      ctx.fillStyle = '#6B7280';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('VAT INCLUDED · CARD PAYMENT', 180, 366);
      ctx.fillText('範例收據縮圖（點擊可放大預覽）', 180, 424);

      return canvas.toDataURL('image/jpeg', 0.78);
    } catch (e) {
      return '';
    }
  }

  TL.DB = {
    getAllExpenses: function () {
      return openDB().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(STORE_EXPENSES, 'readonly');
          var store = tx.objectStore(STORE_EXPENSES);
          var req = store.getAll();
          req.onsuccess = function () {
            var rows = req.result || [];
            rows.sort(function (a, b) {
              if (a.date !== b.date) return a.date < b.date ? 1 : -1;
              return (b.createdAt || 0) - (a.createdAt || 0);
            });
            resolve(rows);
          };
          req.onerror = function () { reject(req.error); };
        });
      }).catch(function () {
        return safeLsGet(LS_FALLBACK_EXPENSES, []);
      });
    },

    saveExpense: function (expense) {
      return openDB().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(STORE_EXPENSES, 'readwrite');
          var store = tx.objectStore(STORE_EXPENSES);
          store.put(expense);
          tx.oncomplete = function () { resolve(expense); };
          tx.onerror = function () { reject(tx.error); };
        });
      }).catch(function () {
        var list = safeLsGet(LS_FALLBACK_EXPENSES, []);
        var idx = list.findIndex(function (x) { return x.id === expense.id; });
        if (idx >= 0) list[idx] = expense;
        else list.unshift(expense);
        safeLsSet(LS_FALLBACK_EXPENSES, list);
        return expense;
      });
    },

    deleteExpense: function (id) {
      return openDB().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(STORE_EXPENSES, 'readwrite');
          var store = tx.objectStore(STORE_EXPENSES);
          store.delete(id);
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { reject(tx.error); };
        });
      }).catch(function () {
        var list = safeLsGet(LS_FALLBACK_EXPENSES, []).filter(function (x) { return x.id !== id; });
        safeLsSet(LS_FALLBACK_EXPENSES, list);
      });
    },

    replaceAllExpenses: function (items) {
      return openDB().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(STORE_EXPENSES, 'readwrite');
          var store = tx.objectStore(STORE_EXPENSES);
          store.clear();
          (items || []).forEach(function (item) {
            if (item && item.id) store.put(item);
          });
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { reject(tx.error); };
        });
      }).catch(function () {
        safeLsSet(LS_FALLBACK_EXPENSES, items || []);
      });
    },

    seedInitialExpensesIfNeeded: function () {
      if (TL.Settings.isSeeded()) {
        return Promise.resolve();
      }
      return TL.DB.getAllExpenses().then(function (existing) {
        if (existing && existing.length > 0) {
          TL.Settings.markSeeded();
          return;
        }
        var today = TL.getTodayISO();
        var now = Date.now();
        var krwRate = TL.Rates ? TL.Rates.getEffectiveRate('KRW') : TL.DEFAULT_RATES_TWD.KRW;
        var sampleReceipt = generateSampleReceiptDataUrl();

        var samples = [
          {
            id: 'sample_seoul_bbq_' + now,
            merchant: '明洞王妃家韓牛烤肉',
            date: today,
            currency: 'KRW',
            amount: 48000,
            twdAmount: Math.round(48000 / krwRate),
            rateUsed: krwRate,
            category: 'food',
            note: '韓牛烤肉、冷麵（範例明細）',
            receiptDataUrl: sampleReceipt,
            createdAt: now,
            updatedAt: now
          },
          {
            id: 'sample_arex_' + (now - 1000),
            merchant: '仁川機場快線 AREX',
            date: today,
            currency: 'KRW',
            amount: 11000,
            twdAmount: Math.round(11000 / krwRate),
            rateUsed: krwRate,
            category: 'transport',
            note: '直達列車單程票（範例明細）',
            receiptDataUrl: '',
            createdAt: now - 1000,
            updatedAt: now - 1000
          }
        ];

        return Promise.all(samples.map(function (s) {
          return TL.DB.saveExpense(s);
        })).then(function () {
          TL.Settings.markSeeded();
        });
      });
    }
  };

  // CSV & JSON Backup / Restore
  TL.Backup = {
    exportCSV: function (expenses) {
      var headers = ['日期', '店家名稱', '分類', '原幣別', '原幣金額', '換算台幣(TWD)', '含1.5%刷卡費', '套用匯率(1TWD)', '備註'];
      var lines = [headers.join(',')];

      function csvCell(val) {
        var s = String(val === null || val === undefined ? '' : val);
        if (/[",\n\r]/.test(s)) {
          return '"' + s.replace(/"/g, '""') + '"';
        }
        return s;
      }

      expenses.forEach(function (ex) {
        var cat = TL.getCategoryMeta(ex.category);
        var row = [
          ex.date || '',
          ex.merchant || '',
          cat.label,
          ex.currency || 'TWD',
          ex.amount || 0,
          Math.round(ex.twdAmount || 0),
          ex.includeCardFee ? '是' : '否',
          ex.rateUsed ? Number(ex.rateUsed).toFixed(6) : '',
          ex.note || ''
        ];
        lines.push(row.map(csvCell).join(','));
      });

      // UTF-8 BOM for Microsoft Excel compatibility with Traditional Chinese
      var csvContent = '\uFEFF' + lines.join('\r\n');
      var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      downloadBlob(blob, '旅遊換匯記帳_' + TL.getTodayISO() + '.csv');
    },

    exportJSON: function (expenses) {
      var payload = {
        app: '旅遊換匯記帳',
        version: 1,
        exportedAt: new Date().toISOString(),
        settings: {
          theme: TL.Settings.getTheme(),
          largeFont: TL.Settings.getLargeFont(),
          cardFeeEnabled: TL.Settings.getCardFeeEnabled(),
          pinnedCurrencies: TL.Settings.getPinnedCurrencies(),
          activeCurrency: TL.Settings.getActiveCurrency(),
          customRates: TL.Settings.getCustomRates()
        },
        expenses: expenses
      };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
      downloadBlob(blob, '旅遊換匯記帳備份_' + TL.getTodayISO() + '.json');
    },

    importJSONFile: function (file) {
      return new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var data = JSON.parse(String(reader.result || '{}'));
            if (!data || !Array.isArray(data.expenses)) {
              reject(new Error('備份檔案格式不正確，找不到記帳資料。'));
              return;
            }
            if (data.settings) {
              if (Array.isArray(data.settings.pinnedCurrencies) && data.settings.pinnedCurrencies.length > 0) {
                TL.Settings.setPinnedCurrencies(data.settings.pinnedCurrencies);
              }
              if (data.settings.customRates && typeof data.settings.customRates === 'object') {
                TL.Settings.setCustomRates(data.settings.customRates);
              }
              if (data.settings.theme === 'light' || data.settings.theme === 'dark') {
                TL.Settings.setTheme(data.settings.theme);
              }
              if (typeof data.settings.largeFont === 'boolean') {
                TL.Settings.setLargeFont(data.settings.largeFont);
              }
              if (typeof data.settings.cardFeeEnabled === 'boolean') {
                TL.Settings.setCardFeeEnabled(data.settings.cardFeeEnabled);
              }
            }
            // Backward-compatible normalization for imported expenses
            var normalized = data.expenses.map(function (item) {
              return Object.assign({ includeCardFee: false }, item);
            });
            TL.DB.replaceAllExpenses(normalized).then(function () {
              TL.Settings.markSeeded();
              resolve(normalized.length);
            }).catch(reject);
          } catch (err) {
            reject(new Error('無法解析 JSON 備份檔案。'));
          }
        };
        reader.onerror = function () {
          reject(new Error('讀取檔案失敗。'));
        };
        reader.readAsText(file, 'utf-8');
      });
    }
  };

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 500);
  }
})(window.TripLedger);
