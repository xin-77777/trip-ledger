# 旅遊換匯記帳 (Trip Ledger PWA)

極簡、現代、零廣告的多幣別匯率計算機與旅遊拍發票 AI 記帳 PWA 網頁應用程式，介面全繁體中文，支援深淺色主題切換與完全離線使用。

## 專案檔案結構

```text
trip-ledger/
├── index.html            # 單頁式手機優先主架構
├── manifest.json         # PWA 安裝設定檔
├── sw.js                 # Service Worker（靜態資源離線快取）
├── css/
│   └── styles.css        # 設計系統、深淺色變數與響應式版面
├── js/
│   ├── data.js           # 30+ 世界貨幣目錄、分類定義與安全算式解析器
│   ├── storage.js        # IndexedDB（記帳與發票縮圖）、localStorage 與 CSV/JSON 備份
│   ├── rates.js          # open.er-api.com 匯率引擎、快取備援與自訂匯率微調
│   ├── ocr.js            # 前端 Canvas 圖片壓縮與 Gemini Vision 發票辨識
│   ├── converter.js      # 分頁 1：多幣別即時換算、計算機鍵盤與拖曳排序
│   ├── expenses.js       # 分頁 2：旅遊花費統計、拍發票記帳與明細管理
│   └── app.js            # 主程式、深淺色切換、設定面板與 Service Worker 註冊
└── icons/
    ├── icon.svg
    ├── icon-192.png
    ├── icon-512.png
    ├── icon-maskable-512.png
    └── apple-touch-icon.png
```

## 部署方式（純前端免後端）

### 1. GitHub Pages
1. 將 `trip-ledger/` 內所有檔案推送至 GitHub Repository。
2. 至 Repository 的 **Settings → Pages**，選擇部署來源為 `main` 分支（根目錄或 `/docs`）。
3. 取得 HTTPS 網址後，用手機瀏覽器開啟即可直接安裝至主畫面。

### 2. Firebase Hosting
```bash
firebase init hosting   # public directory 選擇 .，單頁應用選 N
firebase deploy
```

## 安裝至手機主畫面（PWA）
- **iOS Safari**：開啟 HTTPS 網址 → 點擊底部「分享」按鈕 → 選擇「加入主畫面」。
- **Android Chrome**：開啟 HTTPS 網址 → 點擊右上角選單 → 選擇「安裝應用程式」或「加到主畫面」。

## 啟用拍發票 AI 辨識
1. 前往 Google AI Studio 取得免費 Gemini API Key。
2. 點擊 App 右上角「設定 ⚙️」→ 貼上 Gemini API Key → 按「儲存設定」。
3. 金鑰僅安全存於本機瀏覽器 `localStorage`，離線或未填寫時仍可保留照片縮圖並手動記帳。
