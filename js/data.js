/* ==========================================================================
   旅途小帳本 — Core Data, Currencies, Categories & Safe Calculator Parser
   ========================================================================== */

window.TripLedger = window.TripLedger || {};

(function (TL) {
  'use strict';

  TL.DEFAULT_PINNED = ['TWD', 'KRW', 'JPY', 'MYR', 'SGD', 'USD', 'HKD', 'CNY', 'THB', 'EUR'];

  // Currencies most frequently used by Taiwan travelers (for quick-add in Currency Manager)
  TL.TAIWAN_COMMON_CURRENCIES = [
    'TWD', 'JPY', 'KRW', 'USD', 'HKD', 'CNY', 'THB', 'SGD', 'MYR', 'EUR', 'VND', 'AUD', 'GBP', 'MOP', 'CAD', 'PHP'
  ];

  // Currencies catalog (flag, code, Traditional Chinese name, English search name, symbol, default decimals)
  TL.CURRENCIES = [
    { code: 'TWD', name: '新台幣', en: 'Taiwan Dollar', flag: '🇹🇼', symbol: 'NT$', decimals: 0 },
    { code: 'KRW', name: '韓元', en: 'Korean Won', flag: '🇰🇷', symbol: '₩', decimals: 0 },
    { code: 'JPY', name: '日圓', en: 'Japanese Yen', flag: '🇯🇵', symbol: '¥', decimals: 0 },
    { code: 'MYR', name: '馬來西亞令吉', en: 'Malaysian Ringgit', flag: '🇲🇾', symbol: 'RM', decimals: 2 },
    { code: 'SGD', name: '新加坡元', en: 'Singapore Dollar', flag: '🇸🇬', symbol: 'S$', decimals: 2 },
    { code: 'USD', name: '美元', en: 'US Dollar', flag: '🇺🇸', symbol: '$', decimals: 2 },
    { code: 'HKD', name: '港幣', en: 'Hong Kong Dollar', flag: '🇭🇰', symbol: 'HK$', decimals: 2 },
    { code: 'CNY', name: '人民幣', en: 'Chinese Yuan', flag: '🇨🇳', symbol: '¥', decimals: 2 },
    { code: 'THB', name: '泰銖', en: 'Thai Baht', flag: '🇹🇭', symbol: '฿', decimals: 2 },
    { code: 'EUR', name: '歐元', en: 'Euro', flag: '🇪🇺', symbol: '€', decimals: 2 },
    { code: 'GBP', name: '英鎊', en: 'British Pound', flag: '🇬🇧', symbol: '£', decimals: 2 },
    { code: 'VND', name: '越南盾', en: 'Vietnamese Dong', flag: '🇻🇳', symbol: '₫', decimals: 0 },
    { code: 'PHP', name: '菲律賓披索', en: 'Philippine Peso', flag: '🇵🇭', symbol: '₱', decimals: 2 },
    { code: 'IDR', name: '印尼盾', en: 'Indonesian Rupiah', flag: '🇮🇩', symbol: 'Rp', decimals: 0 },
    { code: 'AUD', name: '澳幣', en: 'Australian Dollar', flag: '🇦🇺', symbol: 'A$', decimals: 2 },
    { code: 'NZD', name: '紐西蘭幣', en: 'New Zealand Dollar', flag: '🇳🇿', symbol: 'NZ$', decimals: 2 },
    { code: 'CAD', name: '加幣', en: 'Canadian Dollar', flag: '🇨🇦', symbol: 'C$', decimals: 2 },
    { code: 'CHF', name: '瑞士法郎', en: 'Swiss Franc', flag: '🇨🇭', symbol: 'CHF ', decimals: 2 },
    { code: 'MOP', name: '澳門幣', en: 'Macanese Pataca', flag: '🇲🇴', symbol: 'MOP$', decimals: 2 },
    { code: 'INR', name: '印度盧比', en: 'Indian Rupee', flag: '🇮🇳', symbol: '₹', decimals: 2 },
    { code: 'AED', name: '阿聯酋迪拉姆', en: 'UAE Dirham', flag: '🇦🇪', symbol: 'AED ', decimals: 2 },
    { code: 'TRY', name: '土耳其里拉', en: 'Turkish Lira', flag: '🇹🇷', symbol: '₺', decimals: 2 },
    { code: 'SEK', name: '瑞典克朗', en: 'Swedish Krona', flag: '🇸🇪', symbol: 'kr', decimals: 2 },
    { code: 'NOK', name: '挪威克朗', en: 'Norwegian Krone', flag: '🇳🇴', symbol: 'kr', decimals: 2 },
    { code: 'DKK', name: '丹麥克朗', en: 'Danish Krone', flag: '🇩🇰', symbol: 'kr', decimals: 2 },
    { code: 'CZK', name: '捷克克朗', en: 'Czech Koruna', flag: '🇨🇿', symbol: 'Kč', decimals: 2 },
    { code: 'PLN', name: '波蘭茲羅提', en: 'Polish Zloty', flag: '🇵🇱', symbol: 'zł', decimals: 2 },
    { code: 'MXN', name: '墨西哥披索', en: 'Mexican Peso', flag: '🇲🇽', symbol: 'MX$', decimals: 2 },
    { code: 'BRL', name: '巴西雷亞爾', en: 'Brazilian Real', flag: '🇧🇷', symbol: 'R$', decimals: 2 },
    { code: 'ZAR', name: '南非蘭特', en: 'South African Rand', flag: '🇿🇦', symbol: 'R', decimals: 2 }
  ];

  TL.CURRENCY_MAP = {};
  TL.CURRENCIES.forEach(function (c) {
    TL.CURRENCY_MAP[c.code] = c;
  });

  TL.getCurrencyMeta = function (code) {
    return TL.CURRENCY_MAP[code] || {
      code: code,
      name: code,
      en: code,
      flag: '💱',
      symbol: code + ' ',
      decimals: 2
    };
  };

  // Sensible baseline rates relative to 1 TWD (offline fallback on first visit)
  TL.DEFAULT_RATES_TWD = {
    TWD: 1,
    KRW: 43.5,
    JPY: 4.75,
    MYR: 0.137,
    SGD: 0.0415,
    USD: 0.0308,
    EUR: 0.0285,
    GBP: 0.0242,
    HKD: 0.240,
    CNY: 0.223,
    THB: 1.06,
    VND: 782,
    PHP: 1.79,
    IDR: 492,
    AUD: 0.0472,
    NZD: 0.0518,
    CAD: 0.0428,
    CHF: 0.0271,
    MOP: 0.247,
    INR: 2.61,
    AED: 0.113,
    TRY: 1.08,
    SEK: 0.332,
    NOK: 0.341,
    DKK: 0.213,
    CZK: 0.722,
    PLN: 0.123,
    MXN: 0.618,
    BRL: 0.181,
    ZAR: 0.562
  };

  TL.CATEGORIES = [
    { id: 'food', label: '餐飲', icon: '🍽️', colorVar: 'var(--cat-food)' },
    { id: 'transport', label: '交通', icon: '🚇', colorVar: 'var(--cat-transport)' },
    { id: 'shopping', label: '購物', icon: '🛍️', colorVar: 'var(--cat-shopping)' },
    { id: 'tickets', label: '門票/娛樂', icon: '🎫', colorVar: 'var(--cat-tickets)' },
    { id: 'other', label: '其他', icon: '📦', colorVar: 'var(--cat-other)' }
  ];

  TL.CATEGORY_MAP = {};
  TL.CATEGORIES.forEach(function (cat) {
    TL.CATEGORY_MAP[cat.id] = cat;
  });

  TL.getCategoryMeta = function (id) {
    return TL.CATEGORY_MAP[id] || TL.CATEGORY_MAP.other;
  };

  // Format numeric amount for currency display
  TL.formatAmount = function (value, code) {
    if (!Number.isFinite(value)) return '0';
    var meta = TL.getCurrencyMeta(code);
    var abs = Math.abs(value);
    var maxFrac = meta.decimals;
    if (maxFrac === 0 && abs > 0 && abs < 1) {
      maxFrac = 2;
    } else if (maxFrac > 0 && abs >= 10000) {
      maxFrac = 0;
    }
    return new Intl.NumberFormat('zh-TW', {
      minimumFractionDigits: 0,
      maximumFractionDigits: maxFrac
    }).format(value);
  };

  // Format with currency symbol (e.g., ₩15,000 or RM 45.50)
  TL.formatWithSymbol = function (value, code) {
    var meta = TL.getCurrencyMeta(code);
    var formatted = TL.formatAmount(value, code);
    var sym = meta.symbol || (code + ' ');
    var needsSpace = /[A-Za-z]$/.test(sym) && !sym.endsWith('$') && !sym.endsWith(' ');
    return sym + (needsSpace ? ' ' : '') + formatted;
  };

  TL.formatTwd = function (value) {
    var rounded = Math.round(Number.isFinite(value) ? value : 0);
    return 'NT$' + new Intl.NumberFormat('zh-TW').format(rounded);
  };

  // Date Helpers
  TL.getTodayISO = function () {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  };

  TL.formatTimestamp = function (ts) {
    if (!ts) return '預設離線匯率';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '預設離線匯率';
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    var hh = String(d.getHours()).padStart(2, '0');
    var mm = String(d.getMinutes()).padStart(2, '0');
    return y + '/' + m + '/' + day + ' ' + hh + ':' + mm;
  };

  TL.formatDateGroupLabel = function (isoDate) {
    if (!isoDate) return '未指定日期';
    var parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    var weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    var wd = isNaN(d.getTime()) ? '' : ' (' + weekdays[d.getDay()] + ')';
    var today = TL.getTodayISO();
    var suffix = isoDate === today ? ' · 今天' : '';
    return parts[0] + '/' + parts[1] + '/' + parts[2] + wd + suffix;
  };

  // Safe Arithmetic Expression Evaluator (no eval!)
  // Supports +, -, *, /, decimals, operator precedence, and trailing operator tolerance.
  TL.evaluateExpression = function (rawExpr) {
    if (!rawExpr || typeof rawExpr !== 'string') return 0;

    var expr = rawExpr
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/,/g, '')
      .replace(/\s+/g, '');

    // Strip trailing incomplete operators or trailing dot for live evaluation
    while (expr.length > 0 && /[+\-*/.]$/.test(expr)) {
      expr = expr.slice(0, -1);
    }
    if (!expr) return 0;

    // Tokenize numbers and operators
    var tokens = [];
    var i = 0;
    while (i < expr.length) {
      var ch = expr[i];
      if ((ch >= '0' && ch <= '9') || ch === '.') {
        var numStr = '';
        var dotCount = 0;
        while (i < expr.length && ((expr[i] >= '0' && expr[i] <= '9') || expr[i] === '.')) {
          if (expr[i] === '.') {
            dotCount++;
            if (dotCount > 1) break;
          }
          numStr += expr[i];
          i++;
        }
        var parsed = parseFloat(numStr);
        if (!Number.isFinite(parsed)) return 0;
        tokens.push({ type: 'num', value: parsed });
      } else if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
        // Unary minus at start or after another operator
        if (ch === '-' && (tokens.length === 0 || tokens[tokens.length - 1].type === 'op')) {
          i++;
          var negStr = '-';
          while (i < expr.length && ((expr[i] >= '0' && expr[i] <= '9') || expr[i] === '.')) {
            negStr += expr[i];
            i++;
          }
          var negVal = parseFloat(negStr);
          tokens.push({ type: 'num', value: Number.isFinite(negVal) ? negVal : 0 });
        } else {
          tokens.push({ type: 'op', value: ch });
          i++;
        }
      } else {
        i++;
      }
    }

    if (tokens.length === 0) return 0;

    // Shunting-yard to RPN
    var output = [];
    var ops = [];
    var prec = { '+': 1, '-': 1, '*': 2, '/': 2 };

    for (var t = 0; t < tokens.length; t++) {
      var tok = tokens[t];
      if (tok.type === 'num') {
        output.push(tok.value);
      } else {
        while (ops.length > 0 && prec[ops[ops.length - 1]] >= prec[tok.value]) {
          output.push(ops.pop());
        }
        ops.push(tok.value);
      }
    }
    while (ops.length > 0) {
      output.push(ops.pop());
    }

    // Evaluate RPN
    var stack = [];
    for (var k = 0; k < output.length; k++) {
      var item = output[k];
      if (typeof item === 'number') {
        stack.push(item);
      } else {
        var b = stack.pop();
        var a = stack.pop();
        if (a === undefined || b === undefined) continue;
        if (item === '+') stack.push(a + b);
        else if (item === '-') stack.push(a - b);
        else if (item === '*') stack.push(a * b);
        else if (item === '/') stack.push(b === 0 ? 0 : a / b);
      }
    }

    var result = stack.length > 0 ? stack[stack.length - 1] : 0;
    if (!Number.isFinite(result)) return 0;
    // Avoid floating point noise like 0.30000000000000004
    return Math.round(result * 1e8) / 1e8;
  };

  TL.formatDisplayExpression = function (rawExpr) {
    if (!rawExpr) return '0';
    return rawExpr.replace(/(\d+\.?\d*)/g, function (match) {
      var parts = match.split('.');
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      return parts.join('.');
    }).replace(/([+−×÷])/g, ' $1 ');
  };
})(window.TripLedger);
