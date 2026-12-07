# GitHub Pages 镜像 (github-pages-mirror)

2026-12-07 起静态前端同时发布在 GitHub Pages:
`https://feihc-sh.github.io/kiddo-scoreboard/`

## 为什么

大陆直连 `kiddo-scoreboard.pages.dev` 慢 (R24: CF 免费版无大陆节点 + DNS 污染 + 出口 QoS)。
镜像走 GitHub Fastly 边缘, 用来对比实测网速。

## 工作方式

- 部署: `.github/workflows/pages-mirror.yml` — push main 且 `public/**` 有变更时发布 `public/` 目录。
- 子路径: Pages 项目页挂在 `/kiddo-scoreboard/` 下, 所有前端静态引用已改为**相对路径**
  (HTML src/href + JS location 跳转 + fighter 资源)。
- API 跨源: 各前端 JS 的 `const API` 在运行时探测 origin — 在 github.io 下指向
  `https://kiddo-scoreboard.pages.dev`; 在 pages.dev / localhost 下保持 `''` (同源)。
- CORS: `src/worker.ts` 的 allow-list 中间件只回答 `https://feihc-sh.github.io`
  这个 Origin (preflight 204 / 简单请求回显 ACAO), 其它 origin 拿不到 CORS 头。
  守卫测试: `tests/unit/cors-github-pages-mirror.test.ts` (7 case)。

## 已知边界 (by design)

- **admin 后台在镜像站登录不上**: 会话 cookie `SameSite=Strict`, 跨源请求本来就不带 —
  admin 请走 pages.dev 原站。
- 孩子端 (/api/me/*, /api/coins/*, /api/public/*) 无鉴权 (M5 前现状), 镜像站全功能可用。
- `?v=N` 缓存参数不变; Safari 缓存问题同原站 (R23), 需要时同样加 cache-bust 参数。
