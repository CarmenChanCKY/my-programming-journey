# My Programming Journey：Hosting、RAM 與靜態生成摘要

## 目前架構與目標

- Blog 前台：Nuxt 3。
- Blog backend：Express + MySQL；目前資料庫在 AWS RDS。
- CMS：React/Vite，可 build 成靜態檔案。
- API rate-limiter gateway：Express + Redis + Nginx；目前不打算搬去新主機。
- 現有 EC2 規格是因 AWS free quota 而選，不當作實際 RAM 用量基準。
- 兩個網站都是個人項目、低流量，優先考慮低成本；目前不打算額外購買 backup service。
- 先只做本機 Docker 測試，不修改或部署 AWS EC2/RDS。

## Hosting 方案討論

### DigitalOcean Droplet

- 官方 Basic Droplet 列價：1 GiB RAM 約 US$6/月、2 GiB 約 US$12/月、4 GiB 約 US$24/月。
- 可自行管理 Linux、Docker Compose 和 MySQL，符合「GitHub Actions build image，Droplet 只負責執行」的方向。
- SSG blog 和 CMS 靜態化後，主機只需跑 backend、MySQL、Nginx；rate-limiter gateway 不包括在這個配置內。
- 1 GiB 可以作低流量試跑目標，但 RAM 餘量有限；2 GiB 較穩妥。若在 VPS 上 build，則要額外預留 build 時的 RAM。

### Hetzner Webhosting

- Webhosting L/XL 才支援 Node.js；Node app 由 konsoleH 管理，不是直接執行 Docker image 的 Docker host。
- Webhosting 提供 MariaDB/PostgreSQL，不是 MySQL 8；把目前 backend 搬到 MariaDB 前，要先測試 SQL、migrations 和 Better Auth 相容性。
- 因此，若要保留 Docker image 部署方式，DigitalOcean Droplet 比 Hetzner Webhosting 更直接。

### Vercel

- Hobby 有免費方案，適合個人項目的靜態前台；目前列有每月 100 GB fast data transfer 和 1M CDN requests。
- 適合放 Nuxt 逐篇生成的靜態 blog，不會取代 Express backend 或 MySQL 主機；若採 Vercel + DO，DO 仍要提供 backend/API 和 MySQL。
- Vercel build 要設定 `npm run generate`、輸出目錄 `.output/public`，以及 `NUXT_PUBLIC_BACKEND_URL`、`NUXT_PUBLIC_SITE_URL`。
- MySQL 文章存在資料庫，CMS 發布文章不會自然觸發 Git 部署；日後可用手動 GitHub Actions workflow 重新生成及部署。
- Vercel build 會呼叫 backend API 取得文章資料；尚未把任何 build 或 deploy workflow 指向 AWS。

## 靜態生成實作

已在 `my-programming-journey` 前台 repo 實作：

- 文章網址由 `/#/post/slug` 改為 `/post/slug`，並加入舊 hash 網址的 client-side 導向。
- build 時使用 backend 的 `GET /post/list` 分頁取得 active、非隱藏文章 slug。選這個 endpoint 是因為 `/categories/all` 會排除停用分類下的文章。
- `npm run generate` 會準備文章路由，再執行 Nuxt static generation；會生成文章頁、首頁分頁、分類、標籤及 archive 頁。
- 關閉自動 link crawling，避免 crawler 追蹤隱藏分頁連結而生成無效頁碼。
- 文章 title、description、canonical URL 和 HTML 會在生成時寫入。
- 修正 hydration 資料流：完整文章 API 回應保留在 Nuxt fetch payload，再由該資料衍生內文、metadata 和畫面所需資料，避免 hydration 後內文變空。
- 未預生成的搜尋／分類結果路徑會 fallback 到 Nuxt `200.html`，再由前端呼叫 backend API。
- 新增 `docker-compose.ssg-test.yml` 和 `nginx-ssg-test.conf` 作本機靜態預覽。

詳細操作步驟另見 [`static-generation-notes.md`](./static-generation-notes.md)。

## 1 GiB Docker 用量模擬方向

- GitHub Actions 負責 build image；不要把 image build 的 RAM 算進 Droplet runtime 容量。
- 在 Docker Desktop 設定 1 CPU、1 GiB memory，測試同時執行 backend、MySQL 和 Nginx。
- Backend 本機 `docker-compose.yml` 使用 development target，會跑 webpack/nodemon，不適合當 production RAM 基準。用 production runner image 測試；build image 應在不受 1 GiB 限制的環境完成。
- `Dockerfile.aws` 的預設 command 會執行 `create-admin.sh`，其中包含資料庫初始化和 Better Auth migration；本機模擬需 override 成單純啟動 backend，並明確使用本機 MySQL `mpj_db`，不可使用 AWS 的 env 或 RDS endpoint。
- 目前 `config/database/connect.ts` 的 `mysql2.createPool` 沒有明確設定 `connectionLimit`。1 GiB profile 可先評估 pool 3–5 個連線、MySQL `innodb_buffer_pool_size` 約 64–128 MiB、`max_connections` 約 10–15；之後依實際 RAM 和請求情況調整。
- 可用 `docker stats` 觀察 container memory；總訪客數不等於同時請求數，RAM 更受併發、MySQL cache 和 backend process 影響。
- Docker Desktop 模擬可作初步判斷，但 CPU、磁碟與網絡效能不會完全等同 DigitalOcean。

## 已執行驗證與目前狀態

- 本機 Docker MySQL/backend 有 14 篇公開文章；執行 static generation 成功生成這 14 篇及首頁第二頁。
- 本機 Nginx 預覽中，直接開啟文章頁和搜尋 fallback 均回應 `200`；文章 HTML 包含標題、內文、metadata，且沒有 loading overlay。
- `npm run build`（原 Node SSR build）成功；build 有非阻塞的 Vuetify CSS `@layer` warnings。
- 最後的 hydration 修正尚未重新測試；依要求，該修正後沒有重跑測試。
- AWS EC2/RDS 沒有被連線或修改；未設定 GitHub Actions 部署流程。
- `.output/public` 是本機資料和 localhost canonical URL 生成的測試輸出，不可直接作 production artifact 部署；正式部署前需用目標 backend/site URL 重新生成。

## 官方價格參考

- [DigitalOcean Droplet Pricing](https://www.digitalocean.com/pricing/droplets)
- [Hetzner Webhosting](https://www.hetzner.com/webhosting/)
- [Vercel Pricing](https://vercel.com/pricing)
- [Nuxt on Vercel](https://vercel.com/docs/frameworks/full-stack/nuxt)
