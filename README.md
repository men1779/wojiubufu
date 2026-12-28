# 我韭不服

一买就跌，一卖就涨？用虚拟本金挑战 30 个交易日，看看这次谁割谁。

[社区主页](https://ohmygame.ai/g/a4zkr7) · [在线试玩](https://uhmw7t58.ohmygame.zone/)

## 下载后怎么玩

下载仓库 ZIP 并解压，双击根目录的 `index.html` 即可离线试玩。图片、字体和音效已经内嵌，不需要安装开发工具。

## 如何继续开发

用 OhMyGame 打开仓库根目录。游戏源码在 `game/`，用微信开发者工具时导入 `game/`。不要直接修改生成的 HTML 文件。

- `game/js/` 包含玩法、钱包、界面、文案、媒体和平台适配。
- `game/openDataContext/` 负责微信好友排行。修改其中的 `ranking.js` 后重新构建，主程序使用的副本会一起更新。
- `game/images/`、`game/fonts/`、`game/audio/` 存放运行资源，字体许可随字体保存。
- `assets/generated/jcw/` 与 `assets/imported/jcw-runtime/` 保留角色原图、表情参考和头像素材。

安装 Node.js 后，在根目录执行 `node tools/build-preview.mjs`，即可重新生成 `index.html` 和 `game/web/` 下的网页版，无需下载依赖。

使用 Vite 预览或打包时，先运行 `npm ci`，再运行 `npm run dev` 或 `npm run build`。构建结果在 `dist/index.html`。

## 检查排行榜

在根目录分别运行以下命令，使用模拟数据验证周期切换、资产排序、头像绘制和好友排行加载。

```sh
node tools/check-dual-ranking.mjs
node tools/check-friends-fix.cjs
```

## 备份范围

仓库保留游戏代码、配置、素材、离线版和构建工具。网页存档在玩家使用的浏览器中，微信存档和好友排行由微信端单独处理。下载仓库不会同步玩家数据。网页版只显示本机排行，广告使用模拟流程。

本项目与其他目录中的副本各自独立。提交到 GitHub 后，社区和微信体验版仍需分别发布才会更新。
