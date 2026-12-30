# 圣心生物官网

贵州圣心生物技术有限公司的中文品牌网站。使用 Astro、TypeScript、React 19 和 Node.js 24。六个内容页在构建时生成，咨询 API 和健康检查由同一 Node 进程提供。发布所需的图片、字体和组件均在本目录内。

## 本机预览

建议使用 Node.js 24 和 npm。打开本文件所在目录，在 Windows PowerShell 中执行以下命令。首次使用或依赖更新后执行一次 `npm.cmd ci`。

```powershell
npm.cmd ci
$env:INQUIRY_MODE = 'local'
npm.cmd run dev -- --host 127.0.0.1 --port 4321
```

在浏览器打开 [首页](http://127.0.0.1:4321/)。用 Ctrl+C 停止。终端中的 `local` 模式只接受直连本机的演示咨询，数据写入 `.data/inquiries/`。请只用虚构的测试信息。未设置收件模式时，页面提供复制咨询内容和已配置的联系方式。

| 地址 | 浏览与验证 |
| --- | --- |
| [首页](http://127.0.0.1:4321/) | 左右切换山野、刺梨和窖藏三幕。在图鉴选一颗果实，经过五步工艺，在下方圆窗中看它如何入坛、成瓶。 |
| [圣果酶原液](http://127.0.0.1:4321/product) | 拖动瓶身、用方向键转动，按 Home 回正。展开果谱，切换四种果实，继续查看报告和常见问题。 |
| [原料与工艺](http://127.0.0.1:4321/craft) | 拖动圆窗分界线对照采摘与窖藏实景，向下查看原料和五个生产步骤。 |
| [品质档案](http://127.0.0.1:4321/quality) | 点击预览或「查看详情」，查看生产许可证、营业执照、作品登记证书与三页检测报告。标准编号另列出处，咨询时带入档案信息。 |
| [关于圣心](http://127.0.0.1:4321/about) | 查看命名手稿，翻阅与放大五张企业影像，切换 2011 至 2024 年间的七个节点。 |
| [商务合作](http://127.0.0.1:4321/contact) | 选择合作意向，查看隐私说明。本地演示可使用 demo@example.test 测试回执。 |

## 单台 Coolify 服务器部署

建议先在受控的测试环境验收。**只把本目录作为私有 Git 仓库根目录**，保留 `package-lock.json`、`.dockerignore`、`Dockerfile`。请勿提交上级目录的其他资料、个人信息或凭据。

**上线前核对公开范围。** [public/documents](public/documents) 中三张未遮挡的原始证照图片、三张缩略图与完整 PDF 将随网站发布，可通过网址直接访问和保存。证件中可见姓名、地址、印章及二维码。营业执照是 2016 年留存副本，需核对现行登记状态。请核实证件公开授权和报告第二页声明，完整保留报告，不单独刊发某页结果。若有不能公开的文件，需要一并移除相应原图、缩略图和页面入口，再重新构建。

1. 在 Coolify 从仓库新建应用，选择 Dockerfile 构建，文件位置为仓库根目录的 `Dockerfile`。关闭纯静态站模式，保持默认启动命令。
2. 设置 Ports Exposes 为 `4321`，Port Mappings 留空。容器监听 `0.0.0.0:4321`，使用 HTTP。健康检查为 HTTP GET `/healthz`，正常响应为 `200 OK`。镜像也内置了相同检查。
3. 按下表配置变量。首次验收用 `INQUIRY_MODE=disabled`。正式域名确定后，在构建和运行两个阶段填写相同的 `PUBLIC_SITE_URL`。每次修改公开变量均需重新构建。
4. 以主域 `example.com` 为例，根域和 `www` 的 A 记录均指向服务器公网 IPv4。有可达的 IPv6 服务时才添加 AAAA。让公网 TCP 80、443 到达 Coolify 代理，应用和数据库端口仅在内网使用。
5. 将 `https://example.com` 和 `https://www.example.com` 换成实际域名并添加到应用，设置 www 跳转主域。由 Coolify 代理处理 HTTPS 和自动证书，保留主域 Host 和正确的代理头。确认现有 CDN、DNS 和证书签发设置兼容后再切流量。
6. 验证 HTTP、HTTPS、www 与根域入口、证书主机名、深层链接和查询参数。打开 `/robots.txt`、`/sitemap.xml`，确认站点地图包含正式主域下的六个网址。验收后保留可回退的应用版本。

| 变量 | 设置位置 | 用途 |
| --- | --- | --- |
| `PUBLIC_SITE_URL` | 构建与运行 | 仅填正式 HTTPS 主域，例如 `https://example.com`，不含路径。未设置时站点地图为空，robots 禁止索引，正式表单关闭。 |
| `PUBLIC_BUSINESS_PHONE`、`PUBLIC_SUPPORT_PHONE` | 构建 | 商务默认使用 15508556731。售后留空时共用商务电话。若 Coolify 已配置旧号码，请清空或更新对应构建变量后重新构建。 |
| `PUBLIC_ICP_NUMBER` | 构建 | 经确认的备案号，留空时隐藏。 |
| `INQUIRY_MODE` | 运行 | 默认 `disabled`，正式接收使用 `postgres`。勿在服务器启用 `local`。 |
| `DATABASE_URL` | 仅运行 | 私有业务库连接串。首次启用前由管理员执行 [建表脚本](db/inquiries.sql)。 |
| `SMTP_HOST`、`SMTP_PORT`、`SMTP_USER`、`SMTP_PASS`、`SMTP_FROM`、`INQUIRY_TO` | 仅运行 | 可选的企业邮箱通知。先落库，再发送，失败后重试。 |

变量示例见 [.env.example](.env.example)。凭据只放在运行时的私密变量中。请勿把密钥写入 PUBLIC_ 变量、构建参数或仓库。

**正式收件前**，请阅读[咨询接收、重试与备份](docs/inquiries.md)，使用独立的 PostgreSQL 业务库和持久卷，安排异机备份与恢复验证。健康检查只反映应用在线情况。请用测试库及测试邮箱验证回执、重复请求、邮件失败与重启后的记录。首次启用 SMTP 会尝试投递库中待通知的记录。

参考 [Coolify Dockerfile](https://coolify.io/docs/applications/builds/dockerfile) · [域名与 HTTPS](https://coolify.io/docs/core/networking/domains) · [环境变量](https://coolify.io/docs/applications/configuration/environment-variables) · [健康检查](https://coolify.io/docs/applications/configuration/health-checks)

## 测试和生产构建

```powershell
npm.cmd run check
npm.cmd run test:backend
npm.cmd run build
$env:PLAYWRIGHT_CHANNEL = 'chrome'
npm.cmd run test:e2e
```

端到端测试用本机 Chrome 启动独立的生产构建，使用 127.0.0.1 的 4397 端口和本地演示数据。若未安装 Chrome，可在新终端运行 `npx.cmd playwright install chromium`，不设置 PLAYWRIGHT_CHANNEL 即可使用 Playwright 自带浏览器。生产产物可用 `npm.cmd start` 单独启动，端口默认为 4321，先关闭占用同一端口的开发服务。

## 性能与缓存

执行 `npm.cmd run build` 时会同时生成 HTML、静态资源和预压缩缓存。生产环境通过 `npm.cmd start` 或 Dockerfile 默认命令启动 [server.mjs](server.mjs)。Coolify 若设过覆盖启动命令，需确保该命令也指向这个入口。直接启动 Astro 的内部入口会跳过缓存与压缩。

首页、产品、原料与工艺、关于圣心的 HTML 使用 60 秒缓存，过期后验证 ETag。品质档案、商务合作、证照与检测报告每次复用前都要验证，原始 PDF 保留分段请求。咨询 API 与健康检查始终禁用缓存。内存缓存仅收录构建清单中的公开文件，按原始和预压缩数据合计限制为 24 MiB。

构建脚本为字体、常用展示图片和标识生成内容版本号。版本与当前文件匹配时，浏览器可缓存一年。带指纹的脚本也长期缓存。未标版本的普通图片默认缓存一小时。替换图片后重新构建，保留查询参数。若反向代理配置了额外缓存，请遵循源站缓存头。详见 [V5.2 手机逐页检查和复访实测](docs/mobile.md)。

详见 [V5 首访、复访和本地服务性能报告](docs/performance.md)。浏览器回归测试包含六个页面的首屏传输预算和缓存行为检查。

## 交互升级

[V5.4 设计与交互复核](docs/refinement.md) 记录六个页面的操作、24 个参考项目的实际用途和手机限速实测。手机导览点开即可输入，首页可横划翻阅证件，产品页能分享具体问答，工艺圆窗可点选完整照片。

[V5.3 站内导览与双端交互](docs/edition.md) 记录 15 个参考项目的使用方式、首访与触控实测。点页头放大镜或按 Ctrl+K 搜索资料，点日月图标切换阅读配色。首页的三幅缩略图支持滑动选景，产品页可以拖动刻度或点击山纹，证照阅读器增加缩放尺和定位图。

[V5.1 交互设计与实测](docs/interaction-design.md) 收录了首页拖动切景、瓶标放大镜、瓶身惯性、工艺圆窗等操作说明，以及十个参考项目的取舍和六个页面的性能对照。

## 设计与内容维护

- [首页封面](src/components/ForestCover.astro) 优先下载匹配屏幕比例的主图，其他场景按操作意图加载。[横拖切景](src/components/cover-gestures.ts) 支持反拖取消，慢网时保留上一张图。[放大镜](src/components/cover-lens.ts) 首次打开时加载，复用当前图片。
- [图鉴和工艺](src/components/Journey.astro) 直接输出 HTML，窄屏接近图鉴时加载 Embla Carousel。选中的果实同步到[山果、陶坛和原液圆窗](src/components/Origins.astro)。宽屏上可随滚动前进或倒回。手机、矮屏及启用减少动态效果的设备用章节按钮操作。
- [产品页](src/pages/product.astro) 通过 [BottleStudy](src/components/BottleStudy.astro) 先显示静态图。[交互控制](src/components/bottleController.ts) 检查节流偏好和 WebGL 2，按需导入[瓶身渲染器](src/components/bottleScene.ts)。静止、离开视口和切到后台时暂停绘制。图形上下文丢失时显示备用图。
- [关于圣心](src/pages/about.astro) 包含 [山形线稿](src/components/MountainLines.astro) 和 [实景影集](src/components/CompanyAlbum.astro)。影集支持滑动、方向键、照片放大和 Esc 关闭。公司和品质页面的检测报告签发日均依据 HC20240614396A 原件第 2 页更新为 2024 年 7 月 3 日。
- 本次新增的照片和题字局部已包含在源码中。在原始资料目录结构下，可另用 `node scripts/archive-media.mjs` 从原始品牌演示文稿提取相关媒体，需 Python 3 解包和 Sharp 转码。确认原始课件版本、媒体编号和用途后再执行。企业照片用于本地审阅，上线前请核对活动照片、人物肖像和手稿的公开授权。
- [品质档案](src/components/QualityArchive.tsx) 与 [咨询表单](src/components/ContactForm.tsx) 使用 [affectUI Clean](https://github.com/flohoeller/affectui) 的分段选择、对话框、文本框和按钮。源文件位于 [组件目录](src/components/ui)，保留 [许可](licenses/affectui.txt)。结构、色彩与字体分别在 [页面模板](src/layouts/Layout.astro) 和 [全局样式](src/styles/global.css) 中维护。
- [原件查看器](src/components/DocumentReader.tsx) 使用 react-zoom-pan-pinch，支持双指、滚轮、双击和拖动。键盘可用 +、-、0 缩放或复位，左右方向键翻页，Esc 关闭。手机上可横滑切换档案，检测报告放大后单指只移动当前页。关闭脚本可直接打开原图及 PDF。
- 更新完整 PDF 后运行 `node scripts/report-pages.mjs`，将两个分辨率的整份三页 WebP 与 PDF 一起提交。PDF.js 仅用于本地生成，网页预览和高清阅读共用各自的整份图。替换为页数、比例或编号不同的报告时，还要同步更新生成脚本、查看器和档案文字。
- 品质档案、放大窗口和企业沿革共用[证照展示组件](src/components/Certificate.tsx)。更换扫描件后，按原图像素重新测量印刷边框，在 `scans` 中更新尺寸和四边留白。核对印章、二维码、落款及边框外的监制文字，并在手机和桌面查看实际效果。「打开原图」保留完整扫描件。
- 原件来自品牌课件《圣果酶SOD·原液源自苗疆的膳食密码AAA - 副本》第 31 页嵌入的图像与原始检测报告 HC20240614396A。仅在原始工作区需要重新提取时执行 `python scripts/documents.py` 和 `node scripts/document-previews.mjs`。部署时直接使用随附文件。标准编号仅见《圣果酶原液生产工艺全解析》第 4 页，未收录标准全文。
- 首页横竖版山野图、刺梨特写、坛口意象和产品页版画由 AI 辅助制作，对应 `public/images` 下的 `forest-bottle*`、`golden-rose`、`amber-jar` 和 `etching`。这些画面仅作创意展示。图鉴、企业影集、工艺实景和证照材料来自原始资料。部分工艺图片展示相关车间环境。
- 企业主体为贵州圣心生物技术有限公司。页面、网站图标和瓶身均使用企业指定的绿色[圣果酶商标](public/images/shengguomei.webp)。影集首图使用品牌课件第 27 页的生产基地设备照片。重新导出原始资料时，媒体脚本不会用旧标识覆盖商标，也不会重新引入已撤下的合影。
- 紫金山纹瓶为创意包装示意。现售版确认后，请同步更新横竖封面、[瓶身贴图](public/study/foil.webp) 与[静态瓶图](public/study/bottle.webp)，核对实物正背面、配料、净含量和贮存信息。重新渲染示意瓶时，请在装有 Chrome 与 Noto SC 字体的电脑上启动本地开发服务，端口为 4321。先执行 `node scripts/bottle-label.mjs`，再执行 `node scripts/bottle-poster.mjs`。这两条命令将分别覆盖瓶身贴图和静态瓶图。
- 发布前请复核影像、手稿、证照及报告的公开授权，尤其是原图里的个人信息与二维码。营业执照为 2016 年历史副本。正式上线前请企业提供最新副本，确认隐私说明、联系方式及实际收件配置。
- 网站已包含 AVIF、WebP 和 WOFF2 字体子集。更新原始摄影素材时可在原工作区执行 `npm.cmd run optimize:media`。更换底图、瓶图、商标或证照后，执行 `npm.cmd run media:variants` 重建适配尺寸。新增标题时更新 [scripts/fonts.py](scripts/fonts.py) 的 `display` 字集，安装 `fonttools[woff]` 后执行 `python scripts/fonts.py`。默认使用 Windows 字体目录下的 Noto SC 可变字体。字体许可在 [public/fonts](public/fonts)。
- [依赖设置](package.json) 对 SVGO 的两个间接依赖指定了更新版本，后续升级 SVGO 时检查能否移除 overrides，并重新跑构建、测试和 `npm.cmd audit`。
