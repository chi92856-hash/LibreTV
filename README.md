# LibreTV 当前维护版

当前使用浅雾玻璃界面。Windows、电视网站、Node、Vercel 和 Netlify 共用 `remake/web` 的页面和 `remake/api.cjs` 的接口处理，不再叠加旧版 desktop/cinema 覆盖样式。

## 启动与构建

需要 Node.js 22 或更新版本。服务器使用 Node 自带功能，不需要安装生产依赖。

- 本机网页：`node remake/server.cjs`，打开 `http://127.0.0.1:8900/`。
- 网络服务：`node server.mjs`，默认监听 8080；支持 `PORT`、`HOST`、`PASSWORD` 环境变量。公开服务禁用本机自定义 API。
- 更新已有 Windows 运行目录：`node scripts/sync-desktop.cjs`；核对文件：加 `--check`。
- 从源码启动 Electron：`npm run desktop`（需要已有 Electron）。
- Windows 安装包：运行 `scripts/build-windows-installer.ps1`；输出 `dist/LibreTV-Setup-Windows-x64.exe` 和 SHA256 文件。复用 `.local-runtime/libretv-remake`，不打包用户数据。安装包尚未签名。
- 当前版本验证：`npm test`。保留的旧版测试依赖历史前端与旧代理，不属于当前版本的默认检查。

## 电视自动更新

Cloudflare Pages 构建命令为 `node scripts/build-tv.cjs`，输出目录为 `dist-tv`。页面、播放引擎或接口更改都会生成新的版本号。

电视 APK 打开现有网站，无需为网页更新重装 APK。页面每五分钟及重新进入前台时检查版本，在未播放、未打开弹窗时刷新；不会为了更新打断正在播放的视频。

Vercel 和 Netlify 的仓库配置使用同一界面与 API，构建时自动使用 `--static`。这两个适配器经过本地检查，本次未在这两个平台实际部署。

## 播放与数据

设置面板会检查内置采集 API 的连接状态，并缓存两分钟。API 可连接只表示能读取片目，不保证每个视频地址都有效。

Windows 桌面版的接口请求与播放器共用 Chromium 网络连接，遵循系统代理设置。内置片源直连失败时，自动尝试现有电视网站的搜索、详情与连接检查接口。连接检查会标明“云端”。只转发片名、内置来源和影片编号，不转发本机密码、自定义 API 地址或收藏历史；云端也不可用时保留错误提示。视频仍从实际片源播放，这不是视频流量代理。

播放失败先尝试恢复连接，再切换到同集线路或其他来源中标题、语言、年份和集数一致的候选项；一轮最多涉及四个候选/线路，保留集数和进度。没有匹配项时显示错误并允许手动选择，不会循环重试或切换到其他作品。外部片源失效和网络限制仍会导致播放失败。

同一浏览器来源中的旧收藏、观看历史会转换为当前格式，保留原始键值。未知来源的旧记录会重新搜索片名。不同设备、浏览器来源和不同桌面程序存储目录之间不会自动迁移或同步。

当前界面只从 `remake/web` 加载；旧覆盖样式、旧窗口覆盖脚本、预览原型和任务创建的 UI 备份已清理。旧版基础页面、代理和历史测试暂留作兼容参考，不会进入当前 Windows/电视发布包。

## 来源与许可

本项目基于 [LibreSpark/LibreTV](https://github.com/LibreSpark/LibreTV) 与 [bestK/tv](https://github.com/bestK/tv) 修改，使用 Apache-2.0 许可，详见 LICENSE。保留上游署名及第三方许可。应用只搜索第三方提供的链接，不储存影视内容；请仅访问有权观看的内容。
