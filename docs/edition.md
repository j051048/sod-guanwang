# 圣果酶官网 · V5.3 交互与性能实测

## 建议体验顺序

1. 在首页点选山野、刺梨或窖藏缩略图，或沿着三幅小图拖动金圈，松手时换景。也可以从主图横拖，手指反向滑回起点即可取消。
2. 进入产品页。拨动瓶身会带惯性，拖动金色刻度尺则停在松手的角度。点「正面」和「山纹」直达两个视角。在瓶身上按左右键转 45°，按住 Shift 每次调 1°，Home 回正。画面是根据包装制作的示意图。
3. 在原料与工艺页拖过四张照片，观察图注、数字与金线。试着按 Esc 撤回，然后用方向键继续选择。工艺步骤松手时才提交选择。
4. 点页头放大镜，或按 /、Ctrl+K、⌘K 打开导览。搜索「检测」「SC10652263011148」「刺梨」「礼品」等关键词，选择后进入所需章节。共 21 个入口。搜索只查本地索引，不上传搜索词，未做 PDF 全文检索。
5. 打开品质档案里的作品登记或检测报告，查看原件。倍率可在 100% 至 600% 间调整，放大时出现可拖动的定位图。用方向键平移，换页后重置倍率。定位图复用已经解码的原件，不额外请求证件图片。
6. 切换日夜阅读，再访问关于圣心和商务合作。默认日间，偏好保存在浏览器本地，跨标签页同步。证照扫描件、绿色商标和包装标贴保留原色。禁用浏览器存储时仍能在当前页面切换。

## 15 个参考项目如何使用

直接使用的五个项目对应六个 npm 包。此次新增 cmdk、Motion、Radix Dialog 和 Radix Slider，沿用 Number Flow 与 bezier-easing。另沿用 Embla、react-zoom-pan-pinch 和 affectUI。新依赖及其传递依赖的许可文本见 [interaction-libraries.txt](../licenses/interaction-libraries.txt)。

| 项目 | 方式 | 在官网中的处理 |
| --- | --- | --- |
| [rdev/liquid-glass-react](https://github.com/rdev/liquid-glass-react) | 局部参考 | 用细亮边、内阴影与轻微折射感表现瓶身拨盘和玻璃按钮。限制透明层面积，手机保留清晰轮廓。 |
| [motiondivision/motion](https://github.com/motiondivision/motion) | 直接使用 | 从 motion/mini 导入 animate。导览图用浏览器合成动画切换，快速扫过时跳过中间图片。 |
| [barvian/number-flow](https://github.com/barvian/number-flow) | 直接使用 | 延续滚动数字，图鉴序号随选择更新，首次操作才加载。省流量连接、静态与减少动态效果时保留普通数字。 |
| [clauderic/dnd-kit](https://github.com/clauderic/dnd-kit) | 交互参考 | 区分点击、水平拖动和垂直滚动。图鉴与画册有启动阈值、指针捕获与 Esc 取消。当前没有可排序列表，沿用 Pointer Events。 |
| [imskyleen/animate-ui](https://github.com/imskyleen/animate-ui) | 交互参考 | 按钮按下、选中与键盘聚焦分别反馈。搜索框和列表保持位置稳定。 |
| [DavidHDev/react-bits](https://github.com/DavidHDev/react-bits) | 交互参考 | 将磁吸效果限制在按钮内的箭头和光泽，保持点击区域固定。 |
| [magicuidesign/magicui](https://github.com/magicuidesign/magicui) | 视觉参考 | 借鉴沿路径流动的高光，用金线和星形指针连接当前位置与山果、陶坛、原液三个章节。 |
| [gre/bezier-easing](https://github.com/gre/bezier-easing) | 直接使用 | 继续以贝塞尔函数控制首页拖动时的跟随幅度。 |
| [juliangarnier/anime](https://github.com/juliangarnier/anime) | 动效参考 | 参考分段节奏。相邻动画用 CSS 和 Web Animations 编排，避免重复安装时间轴引擎。 |
| [airbnb/lottie-web](https://github.com/airbnb/lottie-web) | 暂未接入 | 暂无需要播放的品牌矢量动画文件。瓶身和裁切都由手势连续控制。 |
| [radix-ui/primitives](https://github.com/radix-ui/primitives) | 直接使用 | Dialog 处理导览焦点和弹层，Slider 处理证照倍率与键盘控制。 |
| [react-dropzone/react-dropzone](https://github.com/react-dropzone/react-dropzone) | 暂未接入 | 商务咨询没有收取附件的需求，维持当前信息收集范围。 |
| [apache/echarts](https://github.com/apache/echarts) | 暂未接入 | 检测档案展示原始页面，暂无适合绘制统计图的可比数据系列。 |
| [dip/cmdk](https://github.com/dip/cmdk) | 直接使用 | 导览使用 Command 的输入、分组、列表、键盘选择和空结果组件，增加中文关键词与证号匹配。 |
| [JoseRFelix/react-toggle-dark-mode](https://github.com/JoseRFelix/react-toggle-dark-mode) | 视觉参考 | 以太阳、月亮和星形的 SVG 过渡表达日夜变化。页头用原生按钮，不在初始加载时挂载 React。 |

## 加载与缓存

- 首页三幅图共用 7,146 字节的缩略图，主图仍有独立的横竖屏来源。压缩后的 887 像素竖版 AVIF 为 77,155 字节。
- 宋体标题使用 510 字重的本地子集，补齐「站内导览」等用字。正文继续优先使用系统中文字体。缺少匹配系统字体的设备会额外加载本地无衬线字体。
- 3D 瓶标从同一高分辨率画稿生成 1,152 和 1,792 像素两个版本。按初次渲染高度及像素比选择一个版本。静态模式跳过贴图和渲染器。
- 新缩略图与两档瓶标使用构建内容指纹，版本匹配可缓存一年。证照和报告仍逐次验证，咨询请求禁止缓存。站内导览只在明确交互时加载。鼠标停留约 125 毫秒且网络允许时可提前准备，手机隐藏的配图不下载。首次打开导览会产生额外脚本和样式传输。
- 站内导览的数字、标题、访问路径和关键词保存在 [SiteGuide.tsx](../src/components/SiteGuide.tsx)。更新证照或新增咨询意向时，同步更新索引与站内链接。

## 本地生产构建对照

基线为 V5.2 提交 `2f28653`。两版使用同一台电脑上的 Chrome 159，模拟 390 × 844、像素比 2、下行 4 Mbps、上行 1 Mbps、延迟 80 毫秒、CPU 减速两倍。每个页面各取 3 组冷访和复访，分别取中位数。传输量按 Resource Timing 的 transferSize 统计，含响应头估算，1 kB 等于 1,000 字节。冷访每次使用新上下文，复访在原上下文开新标签。页面进入网络空闲后再记录约 1.25 秒，未主动打开搜索或原件。

| 页面 | 冷访传输 kB，旧 → 新 | 变化 | 最大内容绘制 ms，旧 → 新 | V5.3 短时复访传输 |
| --- | ---: | ---: | ---: | ---: |
| 首页 | 213.4 → 178.2 | −16.5% | 320 → 320 | 0 B |
| 圣果酶原液 | 258.4 → 188.8 | −26.9% | 408 → 448 | 0 B |
| 原料与工艺 | 186.9 → 154.4 | −17.4% | 448 → 436 | 0 B |
| 品质档案 | 240.5 → 207.5 | −13.7% | 604 → 516 | 600 B |
| 关于圣心 | 197.4 → 162.6 | −17.6% | 416 → 452 | 0 B |
| 商务合作 | 220.6 → 188.1 | −14.7% | 452 → 420 | 635 B |

首页最大内容绘制取到的是标题文字。另测主图解码后等待两次动画帧的时间，652 → 579 ms。产品页首图就绪为 502 → 557 ms，瓶身可旋转为 884 → 853 ms。这组结果中，产品和关于页最大内容绘制分别多了 40 和 36 ms。品质档案与商务合作页首次内容绘制分别从 260、276 ms 变为 356、392 ms。新增控件让各页初始脚本传输多了约 2.4 至 4.5 kB。采样数量有限，绘制指标存在波动，不能据此承诺线上提速比例。

**首次与再次打开导览**　手机模拟环境下，从首页点按到搜索框得到焦点后再等两帧，三次中位数为 398 ms。导览首次使用额外传输 96,048 字节，同页关闭再打开为 28 ms、0 字节。使用系统输入法时，键盘弹出耗时没有计入此项。

**连续操作**　首页横拖、产品转瓶、工艺对照各重复 4 次，去除每组首次操作，余下 9 次在 2 倍 CPU 减速下未检测到超过 50 ms 的主线程长任务，动画帧回调间隔的第 95 百分位为 5.6 至 5.7 ms。此值取决于模拟主机刷新率，不能换算成手机真实帧率。

**验证范围**　Astro 检查无报错与警告，生产构建成功，90 项浏览器测试、13 项后端测试通过。日间与夜间各核对六页。演示为本机 Chrome 操作录屏，白色触点仅供演示使用。没有接触 Coolify 实例、生产数据库或用户咨询记录，尚未在实体手机和公网环境测量。

## 如何复测

先构建并在本机启动生产服务。第二个终端在源码根目录执行以下命令，假设本地服务端口为 4621 且 Chrome 可用。

```powershell
$env:PLAYWRIGHT_CHANNEL = 'chrome'
npm.cmd run perf -- 4621 3 final53
node scripts/benchmark-touch.mjs 4621
node scripts/benchmark-guide.mjs 4621
```

性能采样保存在 `.review` 目录。更新图像与字体时分别使用 `scripts/media-variants.mjs`、`scripts/bottle-label.mjs` 和 `scripts/fonts.py`。这些是素材生成工具，部署时无需执行。
