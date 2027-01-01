# Makes the two UI fonts from the open fonts already on this PC.
#   display: Paperlogy ExtraBold, as released
#   text:    Pretendard at weight 600, KS X 1001 Hangul + Latin only, renamed as its licence asks
# Usage: python scripts/fonts.py <folder with PaperlogyExtraBold.woff2, PretendardVariable.woff2 and their licences>
import shutil
import sys
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

src = sys.argv[1]
out = 'src/fonts'
shutil.copyfile(f'{src}/PaperlogyExtraBold.woff2', f'{out}/display.woff2')
shutil.copyfile(f'{src}/LICENSE-Paperlogy.txt', f'{out}/LICENSE-Paperlogy.txt')
shutil.copyfile(f'{src}/LICENSE-Pretendard.txt', f'{out}/LICENSE-Pretendard.txt')
font = instantiateVariableFont(TTFont(f'{src}/PretendardVariable.woff2'), {'wght': 600})
hangul = [b.decode('euc-kr') for b in (bytes([hi, lo]) for hi in range(0xB0, 0xC9) for lo in range(0xA1, 0xFF))]
text = ''.join(hangul) + ''.join(map(chr, range(0x20, 0x7F))) + '×·…–—’‘“”→←↑↓%°±©'
opt = Options()
opt.flavor = 'woff2'
opt.layout_features = ['kern', 'tnum', 'calt', 'liga']
opt.hinting = False
s = Subsetter(opt)
s.populate(text=text)
s.subset(font)
for n in font['name'].names:
    if n.nameID in (1, 3, 4, 6, 16):
        n.string = 'PangText'
font.flavor = 'woff2'
font.save(f'{out}/text.woff2')
