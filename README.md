# 分帳計算機

和朋友出遊、聚餐用的分帳工具：記下誰先付了多少，算出最少筆數的轉帳方式。

- 首頁只有自己的餘額、每個人的長條圖和「記一筆」
- 一筆花費可以由多人一起先付
- 三種分法：平均、按份數、指定金額
- 除不盡的零頭隨機由誰多付，多付的人得到一頂小皇冠
- 選外幣和日期，自動帶入當天的參考匯率（來源：[Frankfurter](https://frankfurter.dev)）
- 匯率存檔後鎖定在每一筆花費，不會隨市場浮動
- 只有最後的轉帳金額四捨五入到整數，可選擇換算成新台幣

不需要建置或安裝，直接用瀏覽器打開網站就能用。

| 檔案 | 內容 |
|---|---|
| `index.html`、`style.css` | 頁面和樣式 |
| `app.js` | 畫面、儲存、匯率 |
| `core.js` | 分攤、皇冠和結算的計算，不碰畫面 |
| `test/core.test.js` | 計算的測試，執行 `node test/core.test.js` |

發布新版本時，`index.html` 裡的 `?v=` 和 `app.js` 的 `VERSION` 要一起更新，瀏覽器才會載入新檔案。

## 上線（GitHub Pages）

1. 到 repository 的 **Settings → Pages**
2. **Source** 選 **Deploy from a branch**
3. **Branch** 選 `release`、資料夾選 `/ (root)`，按 **Save**
4. 等一兩分鐘，網址是 <https://ericakuo.github.io/bill-splitting/>

## 開發流程

| 分支 | 用途 |
|---|---|
| `develop` | 開發中的最新版本，新功能都合併到這裡 |
| `feature/<名稱>` | 單一功能，從 `develop` 開出，完成後合併回 `develop` |
| `release` | 正式版，也是 GitHub Pages 上線的版本 |

1. 從 `develop` 開 `feature/<名稱>` 分支開發並測試。
2. 完成後用 `--no-ff` 合併回 `develop`。
3. 確定發布後，把 `develop` 用 `--no-ff` 合併到 `release`，並打上 `vX.Y.Z` 標籤。

版本號：大改版或不相容的變更加 X，新功能加 Y，修正錯誤加 Z。

`main` 只保留建立專案時的紀錄，不再更新。

## 目前的限制

- 帳本只存在每個人自己的瀏覽器，**還不能多人共用**。換裝置請用「備份」和「匯入備份」。
- Email 登入只用來辨認使用者，**沒有驗證身分**，也不會送到任何伺服器。
- 匯率是每日市場參考價，不含刷卡手續費與換鈔價差。
