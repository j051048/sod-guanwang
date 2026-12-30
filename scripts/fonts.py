"""Rebuild local Noto SC subsets. Requires fonttools[woff]."""
import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib.instancer import instantiateVariableFont

root = Path(__file__).resolve().parent.parent
fontdir = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('C:/Windows/Fonts')
content = ''.join(p.read_text('utf8') for p in (root/'src').rglob('*') if p.suffix in {'.astro','.tsx','.css','.ts','.json','.md'})
common = set(range(32,127)) | set(map(ord,'。、“”·｜！？，（）—–…%　↗'))
chars = {ord(c) for c in content if ord(c)>127} | common
# Only display typography uses this face. Keep CJK body copy out of the
# render-critical serif file. Include dynamic gallery and chapter headings.
display = """
首页圣果酶原液料与工艺品质档案关于心商务合作山入坛时间成味林之实初熟一藏静候发酵
从颗刺梨开始猕猴桃杨梅桑椹后待的故事台江食生产许可营业执照副本登记证书送检样报告行标准引用谈
野四种瓶陶到身这扎根手稿上研发走进基地场技术交流蔬车里第二次在灌装线些年来见面
贵州洽生物有限公责任司企业未找到个测试检测资料查询隐私说明
鲜遇初次甄选相窖过滤调配出中质检饮品植物尊重联络通请返回
站内导览
"""
for family in ['Serif', 'Sans']:
    font = TTFont(fontdir/f'Noto{family}SC-VF.ttf')
    options = subset.Options()
    options.layout_features = ['kern', 'liga', 'locl']
    options.drop_tables += ['BASE','JSTF']
    sub = subset.Subsetter(options=options)
    sub.populate(unicodes=common | set(map(ord,display)) if family=='Serif' else chars)
    sub.subset(font)
    if family == 'Serif':
        # A single optical weight across headings. Keep body text variable.
        instantiateVariableFont(font, {'wght':510}, inplace=True)
    font.recalcTimestamp = False
    font.flavor = 'woff2'
    font.save(root/'public/fonts'/f'shengxin-{family.lower()}.woff2')
