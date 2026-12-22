/* ==========================================================================
   旅途小帳本 — Exchange Rate Engine (open.er-api.com + Offline Cache + Custom Overrides)
   ========================================================================== */

window.TripLedger = window.TripLedger || {};

(function (TL) {
  'use strict';

  var API_URL = 'https://open.er-api.com/v6/latest/TWD';

  var state = {
    rates: Object.assign({}, TL.DEFAULT_RATES_TWD),
    updatedAt: null,
    isOfflineFallback: !navigator.onLine,
    isLoading: false
  };

  function initFromCache() {
    var cached = TL.Settings.getRatesCache();
    if (cached && cached.rates && typeof cached.rates === 'object') {
      state.rates = Object.assign({}, TL.DEFAULT_RATES_TWD, cached.rates);
      state.updatedAt = cached.updatedAt || null;
    }
  }

  initFromCache();

  TL.Rates = {
    getState: function () {
      return state;
    },

    // Rate means: how many units of `code` equal 1 TWD
    getMarketRate: function (code) {
      if (code === 'TWD') return 1;
      var val = state.rates[code];
      if (Number.isFinite(val) && val > 0) return val;
      return TL.DEFAULT_RATES_TWD[code] || 1;
    },

    getCustomRate: function (code) {
      if (code === 'TWD') return null;
      var custom = TL.Settings.getCustomRates();
      var val = parseFloat(custom[code]);
      return Number.isFinite(val) && val > 0 ? val : null;
    },

    // Effective rate used across converter & expense tracker
    getEffectiveRate: function (code) {
      if (code === 'TWD') return 1;
      var custom = TL.Rates.getCustomRate(code);
      if (custom !== null) return custom;
      return TL.Rates.getMarketRate(code);
    },

    hasCustomRate: function (code) {
      return TL.Rates.getCustomRate(code) !== null;
    },

    CARD_FEE_RATE: 0.015,

    convert: function (amount, fromCode, toCode, includeCardFee) {
      if (!Number.isFinite(amount) || amount === 0) return 0;
      if (fromCode === toCode) return amount;
      var fromPerTwd = TL.Rates.getEffectiveRate(fromCode);
      var toPerTwd = TL.Rates.getEffectiveRate(toCode);
      if (!fromPerTwd || !toPerTwd) return 0;
      var result = (amount / fromPerTwd) * toPerTwd;
      if (includeCardFee) {
        var multiplier = 1 + TL.Rates.CARD_FEE_RATE;
        if (fromCode !== 'TWD' && toCode === 'TWD') {
          result = result * multiplier;
        } else if (fromCode === 'TWD' && toCode !== 'TWD') {
          result = result / multiplier;
        }
      }
      return result;
    },

    toTwd: function (amount, fromCode, includeCardFee) {
      return TL.Rates.convert(amount, fromCode, 'TWD', !!includeCardFee);
    },

    // Human-readable unit rate relative to TWD (e.g. "1 KRW ≈ 0.0230 TWD" or "1 USD ≈ 32.47 TWD")
    getUnitTwdLabel: function (code, includeCardFee) {
      if (code === 'TWD') return includeCardFee ? '基準貨幣（含 1.5% 刷卡費）' : '基準貨幣';
      var perTwd = TL.Rates.getEffectiveRate(code);
      if (!perTwd) return '';
      var multiplier = includeCardFee ? (1 + TL.Rates.CARD_FEE_RATE) : 1;
      var oneUnitInTwd = (1 / perTwd) * multiplier;
      if (oneUnitInTwd < 0.1) {
        return '100 ' + code + ' ≈ ' + (oneUnitInTwd * 100).toFixed(2) + ' TWD';
      }
      return '1 ' + code + ' ≈ ' + oneUnitInTwd.toFixed(2) + ' TWD';
    },

    fetchLatest: function () {
      if (!navigator.onLine) {
        state.isOfflineFallback = true;
        return Promise.resolve({ ok: false, offline: true });
      }
      state.isLoading = true;
      var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = controller ? setTimeout(function () { controller.abort(); }, 9000) : null;

      return fetch(API_URL, controller ? { signal: controller.signal } : undefined)
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(function (json) {
          if (timer) clearTimeout(timer);
          if (!json || json.result !== 'success' || !json.rates) {
            throw new Error('Invalid exchange rate response');
          }
          state.rates = Object.assign({}, TL.DEFAULT_RATES_TWD, json.rates, { TWD: 1 });
          state.updatedAt = Date.now();
          state.isOfflineFallback = false;
          state.isLoading = false;
          TL.Settings.setRatesCache({
            rates: state.rates,
            updatedAt: state.updatedAt
          });
          return { ok: true, updatedAt: state.updatedAt };
        })
        .catch(function (err) {
          if (timer) clearTimeout(timer);
          state.isLoading = false;
          state.isOfflineFallback = true;
          return { ok: false, error: err && err.message ? err.message : '無法取得匯率' };
        });
    }
  };
})(window.TripLedger);
