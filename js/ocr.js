/* ==========================================================================
   旅途小帳本 — Image Compression & Gemini Vision API Receipt OCR
   ========================================================================== */

window.TripLedger = window.TripLedger || {};

(function (TL) {
  'use strict';

  var GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

  // Resize and compress receipt image on canvas for fast upload & compact IndexedDB storage
  TL.compressReceiptImage = function (file, maxDimension, quality) {
    maxDimension = maxDimension || 960;
    quality = quality || 0.72;

    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          if (w > maxDimension || h > maxDimension) {
            if (w >= h) {
              h = Math.round((h * maxDimension) / w);
              w = maxDimension;
            } else {
              w = Math.round((w * maxDimension) / h);
              h = maxDimension;
            }
          }
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, w);
          canvas.height = Math.max(1, h);
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          var dataUrl = canvas.toDataURL('image/jpeg', quality);
          var base64 = dataUrl.split(',')[1] || '';
          resolve({
            dataUrl: dataUrl,
            base64: base64,
            mimeType: 'image/jpeg'
          });
        };
        img.onerror = function () {
          reject(new Error('無法載入圖片檔案'));
        };
        img.src = ev.target.result;
      };
      reader.onerror = function () {
        reject(new Error('讀取圖片失敗'));
      };
      reader.readAsDataURL(file);
    });
  };

  TL.recognizeReceiptWithGemini = function (base64, mimeType, apiKey) {
    if (!apiKey) {
      return Promise.reject({ code: 'NO_API_KEY', message: '尚未設定 Gemini API Key' });
    }
    if (!navigator.onLine) {
      return Promise.reject({ code: 'OFFLINE', message: '目前處於離線狀態' });
    }

    var prompt = [
      '你是一個精準的旅遊收據與發票辨識助手。請仔細閱讀這張發票或收據圖片，並嚴格只回傳一個 JSON 物件（不要任何 Markdown 標記或額外文字），包含以下欄位：',
      '{',
      '  "merchant": "店家名稱（請盡量保留清晰名稱，必要時可附簡短中文）",',
      '  "date": "消費日期，格式為 YYYY-MM-DD；若圖片看不出來請留空字串",',
      '  "currency": "三位大寫 ISO 幣別代碼，例如 KRW、JPY、MYR、SGD、TWD、USD、EUR、THB、HKD 等；依語言、幣別符號、稅別與地區判斷",',
      '  "amount": 含稅實付總金額（純數字，不含逗號與幣別符號；若看不出來請填 0）,',
      '  "category": "從 food, transport, shopping, tickets, other 中擇一（餐飲=food、交通=transport、購物=shopping、門票/娛樂=tickets、其他=other）",',
      '  "note": "簡短品項摘要（繁體中文，15字以內，可留空）"',
      '}'
    ].join('\n');

    var body = {
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType || 'image/jpeg',
                data: base64
              }
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json'
      }
    };

    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 25000) : null;

    return fetch(GEMINI_ENDPOINT + '?key=' + encodeURIComponent(apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller ? controller.signal : undefined
    })
      .then(function (res) {
        if (timer) clearTimeout(timer);
        if (!res.ok) {
          return res.json().catch(function () { return {}; }).then(function (errJson) {
            var detail = errJson && errJson.error && errJson.error.message ? errJson.error.message : ('HTTP ' + res.status);
            if (res.status === 400 || res.status === 401 || res.status === 403) {
              throw { code: 'AUTH_ERROR', message: 'Gemini API Key 無效或權限不足（' + detail + '）' };
            }
            throw { code: 'API_ERROR', message: 'AI 辨識服務暫時無法使用（' + detail + '）' };
          });
        }
        return res.json();
      })
      .then(function (json) {
        var text = '';
        try {
          text = json.candidates[0].content.parts[0].text || '';
        } catch (e) {
          throw { code: 'PARSE_ERROR', message: '無法從 AI 回應取得辨識結果' };
        }
        var cleaned = text.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
        var parsed;
        try {
          parsed = JSON.parse(cleaned);
        } catch (e) {
          var match = cleaned.match(/\{[\s\S]*\}/);
          if (!match) throw { code: 'PARSE_ERROR', message: 'AI 回傳格式異常，請改為手動輸入' };
          parsed = JSON.parse(match[0]);
        }

        var validCategories = ['food', 'transport', 'shopping', 'tickets', 'other'];
        var cat = validCategories.indexOf(parsed.category) >= 0 ? parsed.category : 'other';
        var code = typeof parsed.currency === 'string' ? parsed.currency.trim().toUpperCase() : '';
        if (!/^[A-Z]{3}$/.test(code)) code = '';

        var dateStr = typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date.trim())
          ? parsed.date.trim()
          : TL.getTodayISO();

        var amountNum = parseFloat(String(parsed.amount || '0').replace(/,/g, ''));
        if (!Number.isFinite(amountNum) || amountNum < 0) amountNum = 0;

        return {
          merchant: (parsed.merchant || '').trim(),
          date: dateStr,
          currency: code,
          amount: amountNum,
          category: cat,
          note: (parsed.note || '').trim()
        };
      })
      .catch(function (err) {
        if (timer) clearTimeout(timer);
        if (err && err.code) throw err;
        if (err && err.name === 'AbortError') {
          throw { code: 'TIMEOUT', message: 'AI 辨識逾時，請直接手動填寫' };
        }
        throw { code: 'NETWORK_ERROR', message: '連線失敗，已切換至手動記帳模式' };
      });
  };
})(window.TripLedger);
