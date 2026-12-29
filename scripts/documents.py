"""Copy the original certificates and the complete report into the local site.
Run only in the workspace containing the original company archive.
"""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

root = Path(__file__).resolve().parent.parent
originals = root.parent / '01_原始资料'
dest = root / 'public' / 'documents'
dest.mkdir(parents=True, exist_ok=True)

def save(name, data):
    target = dest / name
    target.write_bytes(data)
    assert target.read_bytes() == data
    print(name, len(data), sha256(data).hexdigest())

with ZipFile(next((originals/'01_品牌与公司').glob('圣果酶SOD*.pptx'))) as source:
    for file, n in [('production',168),('business',169),('artwork',170)]:
        save(file+'.png',source.read('ppt/media/image'+str(n)+'.png'))
save('HC20240614396A.pdf',next((originals/'05_检测报告').glob('*HC20240614396A*.pdf')).read_bytes())
