"""Rebuild the two bundled web subsets from licensed Noto variable TTFs. Requires fonttools."""
import re
import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools import subset

root = Path(__file__).resolve().parent.parent
fontdir = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('C:/Windows/Fonts')
content = ''.join(p.read_text('utf8') for p in (root/'src').rglob('*') if p.suffix in {'.astro','.tsx','.css','.ts','.json','.md'})
chars = set(ord(c) for c in content) | set(range(32,127)) | set(range(0x2000,0x2070))
for family in ['Serif', 'Sans']:
    font = TTFont(fontdir/f'Noto{family}SC-VF.ttf')
    options = subset.Options()
    options.layout_features = ['kern', 'liga', 'locl']
    options.drop_tables += ['BASE','JSTF']
    sub = subset.Subsetter(options=options)
    sub.populate(unicodes=chars)
    sub.subset(font)
    font.flavor = 'woff'
    font.save(root/'public/fonts'/f'shengxin-{family.lower()}.woff')
