export type Chapter = [title: string, href: string, image: string, keywords: string, description: string];
export const sections: [string, Chapter[]][] = [
  ['山野与原液', [
    ['圣果酶原液','/product','forest-bottle-portrait-sm','shengguomei sod 产品介绍 瓶身 包装','转动瓶身，细看正标与山纹'],
    ['四果图鉴','/craft#orchard','golden-rose-portrait','原料与工艺 刺梨 猕猴桃 杨梅 桑椹 桑葚 水果 cili','从一颗金黄的刺梨开始'],
    ['发酵与窖藏','/craft#cellar','cellar-portrait','工艺 生产 灌装 陶坛 质检 gongyi','走进台江的陶坛长廊'],
    ['配料与常见问题','/product#product-questions','bottle-sm','原料 包装 贮存 储存 饮用 规格 保质期 咨询 FAQ','了解原液的配料与贮存方式'],
  ]],
  ['品质档案', [
    ['检测报告','/quality?tab=report','vats-sm','品质档案 检测资料 检验 报告原文 HC20240614396A PDF baogao jiance','查阅送检样品的三页报告'],
    ['食品生产许可证','/quality?tab=license','vats-sm','品质档案 证照 资质 SC10652263011148','查看食品生产许可证副本'],
    ['营业执照','/quality?tab=business','field-sm','品质档案 证照 资质 公司登记 信用代码 91522630322474161J','查看 2016 年留存副本'],
    ['作品登记证书','/quality?tab=artwork','etching-sm','品质档案 商标 标识图 版权 证照 著作权 国作登字-2022-F-10008583','翻阅圣果酶标识图作品登记证书'],
    ['执行标准','/quality?tab=standard','vats-sm','品质档案 企业标准 Q/SX 0002 S-2024','查阅产品引用的企业标准'],
  ]],
  ['关于圣心', [
    ['公司介绍','/about','hillside-sm','贵州圣心生物技术有限公司 关于圣心 台江 shengxin','到贵州台江认识圣心生物'],
    ['品牌手稿','/about#story','etching-sm','关于圣心 故事 品牌由来 标识 商标','从手稿看圣果酶的名字'],
    ['发展历程','/about#history','mountain-sm','关于圣心 历史 时间线','回看在台江的这些年'],
    ['研发与生产相册','/about#album','vats-sm','关于圣心 工厂 车间 影像 照片','翻看研发与生产记录'],
    ['首页画册','/','forest-bottle-portrait-sm','主页 山果入坛 时间成味 home','在山野、果实与陶坛之间切换'],
  ]],
  ['商务合作', [
    ['联系我们','/contact','hillside-sm','商务合作 联系方式 公司地址 电话 手机 lianxi','查找咨询电话与公司地址'],
    ['渠道经销','/contact?intent=channel','forest-bottle-portrait-sm','商务合作 加盟 代理 批发 采购','洽谈销售渠道与区域合作'],
    ['企业礼赠','/contact?intent=gift','bottle-sm','商务合作 团购 礼品 定制 采购','沟通礼赠场合与采购数量'],
    ['场景体验','/contact?intent=experience','golden-rose-portrait','商务合作 展示 活动 门店','咨询门店与活动展示'],
    ['产业协作','/contact?intent=industry','field-sm','商务合作 供应 技术','交流原料供应与产业合作'],
    ['产品咨询','/contact?intent=product','bottle-sm','商务合作 价格 购买','咨询包装、配料与贮存'],
    ['售后服务','/contact?intent=support','hillside-sm','商务合作 联系 客服 反馈 shouhou','联系圣心售后团队'],
  ]],
];
export const entries = sections.flatMap(([, items]) => items);
const clean = (s: string) => s.toLowerCase().replace(/\s/g, '');
export function match(value: string, query: string, keywords: string[] = []) {
  const words = query.toLowerCase().trim().split(/\s+/);
  const haystack = clean(value + keywords.join(''));
  if (!words.every(word => haystack.includes(word))) return 0;
  return value.includes(query.trim()) ? 1 : .5;
}
