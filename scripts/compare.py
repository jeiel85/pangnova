# Two rows of the same moments, old above new. Usage: python scripts/compare.py out.png width old1,old2,... new1,new2,...
import sys
from PIL import Image

out, width, old, new = sys.argv[1], int(sys.argv[2]), sys.argv[3].split(','), sys.argv[4].split(',')
rows = [[Image.open(f).convert('RGB') for f in r] for r in (old, new)]
rows = [[i.resize((width, round(i.height * width / i.width)), Image.LANCZOS) for i in r] for r in rows]
tall = min(i.height for r in rows for i in r)
pad = 16
sheet = Image.new('RGB', (len(old) * (width + pad) + pad, 2 * (tall + pad) + pad), (236, 236, 240))
for y, r in enumerate(rows):
    for x, i in enumerate(r):
        sheet.paste(i.crop((0, 0, width, tall)), (pad + x * (width + pad), pad + y * (tall + pad)))
sheet.save(out)
print(sheet.size)
