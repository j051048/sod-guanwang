# 圣果酶官网 V5.4 · 设计与交互复核

## 先试这几处

1. **[首页](../src/components/ForestCover.astro)**　沿底部三幅小图拖动，松手切景。向下到[品质档案](../src/components/ArchiveIndex.astro)，桌面悬停目录或按方向键翻页，手机直接在原件上横划。点当前图片进入对应档案。
2. **[产品](../src/pages/product.astro)**　拨动瓶身，切至山纹。往下拖动四果圆窗，可以在松手之前预览相邻果实。点问题旁的复制按钮分享指定答案，如 `/product#answer-storage`。
3. **[原料与工艺](../src/pages/craft.astro)**　点「山地采摘」或「陶坛窖藏」看完整照片。点中间「恢复对照」回到双图，也可以随时接手拖动。
4. **[品质档案](../src/components/QualityArchive.tsx)**　点编号旁的复制图标。剪贴板受限时会选中原值。预览沿用原扫描件的裁边参数，阅读器可看原件。营业执照标注 2016 年留存，执行标准仅有编号引用，配图注明生产车间实景。
5. **[关于圣心](../src/pages/about.astro)**　从台江实拍进入[企业影集](../src/components/CompanyAlbum.astro)，拖动胶片选片。沿革可按年份定位，查看证照后返回对应年份。
6. **[商务合作](../src/components/ContactForm.tsx)**　七个咨询方向各有三条可编辑问题。选择后点第二次能撤回原句。未启用在线收件时保留复制与电话入口，不发送表单。
7. **[全站导览](../src/components/reading-tools.ts)**　手机点放大镜直接输入「检测」「礼品」或证号，搜索词只在本地处理。桌面支持 /、Ctrl+K、⌘K、方向键、回车与 Escape。更新词条请改[共享目录](../src/components/guide-index.ts)。

## 24 个项目的实际用途

五个项目提供现有运行时包，affectUI 提供已纳入源码的组件。其余 15 个项目用于设计、实现参考或验收，3 个暂缓接入。本次没有增加 npm 依赖。下表描述本站的采用方式，组件样式与动效参数由本项目决定。

| 来源 | 采用方式 | 在本站的取舍 |
| --- | --- | --- |
| [rdev/liquid-glass-react](https://github.com/rdev/liquid-glass-react) | 视觉参考 | 只给瓶身拨盘、局部按钮加亮边和半透明底，保留图像对比度。 |
| [motiondivision/motion](https://github.com/motiondivision/motion) | 直接使用 | 桌面导览使用 motion/mini。图片解码后再切换，移动鼠标经过多项时取消过期预览。 |
| [barvian/number-flow](https://github.com/barvian/number-flow) | 直接使用 | 画册与原料图鉴共用按需加载的数字动效。减少动态效果时显示静态序号。 |
| [clauderic/dnd-kit](https://github.com/clauderic/dnd-kit) | 手势参考 | 水平移动超过阈值才开始拖动，纵滑交给浏览器。处理指针捕获、取消和回拉。 |
| [imskyleen/animate-ui](https://github.com/imskyleen/animate-ui) | 组件参考 | 证照编号复制、咨询问题选中和手动复制都有就地反馈。 |
| [DavidHDev/react-bits](https://github.com/DavidHDev/react-bits) | 交互参考 | 磁吸反馈限制在箭头和光泽上，点击区域保持固定。 |
| [magicuidesign/magicui](https://github.com/magicuidesign/magicui) | 视觉参考 | 路径高光、金线进度和星形刻度标示当前章节，首页线描取自瓶标山纹。 |
| [gre/bezier-easing](https://github.com/gre/bezier-easing) | 直接使用 | 首页拖动位移使用贝塞尔曲线，松手时衔接当前进度。 |
| [juliangarnier/anime](https://github.com/juliangarnier/anime) | 动效参考 | 按阅读次序组织线描、图文和换景，沿用 CSS 与 Web Animations 实现节奏编排。 |
| [airbnb/lottie-web](https://github.com/airbnb/lottie-web) | 评估后暂缓 | 现有交互需双向跟手，暂无要播放的品牌 Lottie 成片。 |
| [radix-ui/primitives](https://github.com/radix-ui/primitives) | 直接使用 | 桌面导览用 Dialog 管理弹层和焦点，证件阅读器用 Slider 操作缩放。 |
| [react-dropzone/react-dropzone](https://github.com/react-dropzone/react-dropzone) | 评估后暂缓 | 商务咨询只收文字，不额外收集客户附件。 |
| [apache/echarts](https://github.com/apache/echarts) | 评估后暂缓 | 检测资料来自原件，缺少同口径的序列数据，直接提供报告与编号。 |
| [dip/cmdk](https://github.com/dip/cmdk) | 直接使用 | 桌面搜索复用 Command、分组和键盘选择。两端共用 21 项本地目录与词条匹配函数。 |
| [JoseRFelix/react-toggle-dark-mode](https://github.com/JoseRFelix/react-toggle-dark-mode) | 视觉参考 | 日月图形表示阅读偏好，保留日夜对比度和证照、商标原色。 |
| [flohoeller/affectui](https://github.com/flohoeller/affectui) | 本地组件 | 沿用 [Clean 组件](../src/components/ui) 的按钮、弹窗、输入框和分段控件，保留[许可](../licenses/affectui.txt)。 |
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | 审查方法 | 分开检查内容层级、交互、窄屏和性能，按真实操作回查误触、空档和视觉跳动。 |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | 设计规范 | 常用控件采用约 44 CSS 像素的触控范围，检查焦点、横屏和减少动态效果。 |
| [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | 构图参考 | 将首屏重心留给实物，瓶身、标题和三幅小图以不同尺度组织。 |
| [LeoStehlik/no-slop-ui](https://github.com/LeoStehlik/no-slop-ui) | 信息层级 | 档案优先呈现原件、名称和可复制编号，保留来源年份，执行标准说明材料边界。 |
| [anthropics/skills](https://github.com/anthropics/skills) | 设计规范 | 围绕品牌瓶标、山形和台江实拍做视觉识别，让每个章节有独立构图。 |
| [agshinrajabov/no-slop-design](https://github.com/agshinrajabov/no-slop-design) | 流程参考 | 咨询从访客问题起步。选中后仍可自由编辑，取消选择只撤回未改写的原句。 |
| [Nutlope/hallmark](https://github.com/Nutlope/hallmark) | 设计审阅 | 逐页检查首屏、字号、图像主体、留白和动作位置，避免六页重复同一种构图。 |
| [emilkowalski/skills](https://github.com/emilkowalski/skills) | 动效规范 | 按下快速回应，手指拖动时去掉滞后，松手才过渡。短时间内换向时旧动画可取消。 |

## 加载和缓存

- 手机导览使用原生 dialog 同步聚焦，再按需载入目录和列表样式。目录到达前输入的关键词与回车会保留。桌面保留带图片预览的 cmdk 导览。首次加载失败时均可用常规菜单。
- 首页档案接近视口才绑定，切换时只请求目标预览。关于页手稿和第二屏照片跟随阅读位置加载。首页横版和竖版瓶身保留 4:4:4 色度采样，商标使用独立的透明 AVIF，原始 WebP 及证件扫描文件均保留。
- 继续使用带内容指纹的静态资源长期缓存，证照与报告单独验证，咨询接口禁止缓存。生产构建由 Node 服务协商 Brotli 和 gzip。部署时沿用项目现有的 Coolify 配置。
- 构建阶段读取入口模块的静态 import，为每页直接使用的小脚本生成低优先级 modulepreload。动态导入的导览、阅读器、WebGL 和高清图仍由交互或进入视口触发。小屏瓶标贴图保持 1,152 像素，WebP 文件从 69,944 减至 59,276 字节。

## 手机限速实测

本机生产构建，Chrome 159 无头模式。390 × 844，DPR 2，CPU 放慢 2 倍，4 Mbps 下行、1 Mbps 上行、80 毫秒延迟。六页各用三个全新浏览器上下文，先首访再复访，表内为中位数。传输量使用 Resource Timing 的 transferSize，含浏览器估算的响应头。首访统计覆盖加载后静置阶段，不含主动浏览后续章节的请求。时间单位为毫秒，字节单位为 B。对照组为 V5.3 已保存的同配置采样，未在同一时刻并测。

| 页面 | 首访 B，V5.3 → V5.4 | 首次绘制 FCP | 最大内容绘制 LCP | 复访 LCP | 复访 B，本版 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 首页 | 178,194 → 169,849 | 320 → 332 | 320 → 332 | 120 → 124 | 0 |
| 产品 | 188,840 → 177,858 | 440 → 408 | 448 → 420 | 192 → 172 | 0 |
| 原料与工艺 | 154,368 → 142,377 | 424 → 368 | 436 → 380 | 176 → 136 | 0 |
| 品质档案 | 207,518 → 205,268 | 356 → 332 | 516 → 516 | 228 → 244 | 600 |
| 关于圣心 | 162,593 → 101,342 | 428 → 452 | 452 → 480 | 196 → 192 | 0 |
| 商务合作 | 188,059 → 187,389 | 392 → 396 | 420 → 420 | 260 → 244 | 635 |

六页首访合计从 1,079,572 降至 984,083 字节。各页面独立首访，合计会重复计入公用资源。关于页首访少传 37.7%，但 LCP 比旧版多 28 毫秒，首页也多 12 毫秒。复访时首页、品质档案分别多 4 和 16 毫秒。每组仅三次，不能将小幅变化视为稳定加速或退化。

工艺页补充两幅首屏照片的响应式预加载前，LCP 为 536 毫秒。构建清单比对确认最后一次仅工艺页 HTML 有变化，该行使用调整后独立三轮采样。首次冷启为 668 毫秒，另两次为 368、380 毫秒，其余五页沿用同一版资源的六页联测。

**手机导览**　从按下搜索键到输入框获得焦点后两帧，首次中位数从 398 毫秒降至 21 毫秒，新增传输从 96,048 降至 3,192 字节。列表首项进入 DOM 后两帧的中位时间为 131 毫秒。再次打开时输入框和列表分别为 12、20 毫秒，另传 0 字节。旧版只测了焦点，没有独立采样列表。此项不含真实手机软键盘的展开时间。

**瓶身与首图**　首页主图解码后两帧从 579 到 554 毫秒。产品静态图从 557 到 425 毫秒，旋转控件出现从 853 到 684 毫秒。LCP 元素可能是标题或背景，不能代替瓶身可操作时间。首轮设计稿的旋转控件为 916 毫秒。

**连续拖动**　单独在 2 倍 CPU 限制下模拟首页切景、产品瓶身和工艺圆窗。各预热一次，再测三次。九次采样的 requestAnimationFrame 间隔 P95 范围为 5.6–5.7 毫秒，间隔超过 25 毫秒共 0 次，观察到 0 个长任务。这个指标反映无头浏览器的调度表现，不能换算成实体屏幕帧率或手指到屏幕的延迟。页面加载采样中最大的 CLS 为 0.0000。

## 验证与复现

浏览器完整回归 104 项、后端 13 项均通过。工艺页最后调整后再次验证 18 项相关用例。静态检查无错误和警告，保留一条 keyCode 弃用提示，以兼容 Safari 中文选词时的回车。两段演示在最终加载次序调整前录制，呈现操作路径，计时以表格为准。

使用 Node 24 运行 npm run check、npm run build 和 npm run test:backend。将 PLAYWRIGHT_CHANNEL 设为 chrome 后执行 npm run test:e2e。性能脚本在生产构建上运行，下面示例假定本机服务已监听 4622 端口。

```sh
npm run perf -- 4622 3 final54
node scripts/benchmark.mjs 4622 3 craft54 /craft
node scripts/benchmark-guide.mjs 4622
node scripts/benchmark-touch.mjs 4622
```

本轮没有在实体 iPhone、Android 或公网 Coolify 实例上测试。演示使用本地禁用收件模式，咨询提交、重试与隐私说明在隔离测试服务上验证。
