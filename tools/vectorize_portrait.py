"""Turn a flat-coloured character drawing into a cleaned, cel-shaded SVG portrait.

Prototype used for art/portraits/octave.svg. Palette and shading constants are
tuned for that drawing; other characters need their own palette entries.

Usage: python3 tools/vectorize_portrait.py art/source/octave.jpg art/portraits/octave.svg
Needs: potrace (apt), numpy, opencv-python-headless, pillow. Run it from a scratch
directory: it writes intermediate .pbm/.svg files to the current directory.
"""
import numpy as np, cv2, subprocess, os, sys
from PIL import Image
src=sys.argv[1]; out=sys.argv[2]
im=np.array(Image.open(src).convert('RGB')).astype(np.int32)
H,W,_=im.shape
# source palette -> label
P={ 'white':(255,255,255),'fur':(178,65,0),'line':(3,2,7),'muzzle':(216,221,215),
    'ear':(178,114,77),'hair':(114,41,6),'iris':(25,25,140)}
names=list(P); pal=np.array([P[n] for n in names])
d=((im[:,:,None,:]-pal[None,None])**2).sum(-1)
lab=d.argmin(-1)
LINE=names.index('line'); WHITE=names.index('white')
# line mask: dark pixels (be generous)
lum=im.mean(-1)
line=(lum<90)&(np.abs(im[:,:,2]-im[:,:,0])<60)
lab[line]=LINE
# background = white connected to border
wm=(lab==WHITE).astype(np.uint8)
n,cc=cv2.connectedComponents(wm)
border=set(np.unique(np.concatenate([cc[0],cc[-1],cc[:,0],cc[:,-1]])))-{0}
bg=np.isin(cc,list(border))
names.append('eyewhite'); EW=len(names)-1
lab[(lab==WHITE)&~bg]=EW
names.append('bg'); BG=len(names)-1
lab[bg]=BG
# fill line pixels with nearest non-line label
nonline=(lab!=LINE).astype(np.uint8)
dist,idx=cv2.distanceTransformWithLabels((lab==LINE).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
ys,xs=np.nonzero(nonline)
lut=np.zeros(idx.max()+1,np.int64); lut[idx[ys,xs]]=lab[ys,xs]
fill=lut[idx]
# clean small specks with mode filter per label
def clean(mask,k=5):
    m=mask.astype(np.uint8)*255
    m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((k,k),np.uint8))
    m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((k,k),np.uint8))
    return m>127
def trace(mask,name,turd=30):
    pbm=f'{name}.pbm'
    Image.fromarray(((~mask)*255).astype(np.uint8)).convert('1').save(pbm)
    subprocess.run(['potrace','-s','-o',f'{name}.svg','-t',str(turd),'-a','1.1','-O','0.4',pbm],check=True)
    s=open(f'{name}.svg').read()
    g=s[s.index('<g'):s.rindex('</g>')+4]
    return g
sil=clean(fill!=BG,7)
n,cc,st,_=cv2.connectedComponentsWithStats(sil.astype(np.uint8))
big=1+np.argmax(st[1:,cv2.CC_STAT_AREA]); sil=cc==big
sil=cv2.morphologyEx(sil.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((15,15),np.uint8))>0
layers=[]
newpal={'fur':'#c65a1e','muzzle':'#eef0ec','ear':'#d38f6a','hair':'#6e2a10','iris':'#2a3cb8','eyewhite':'#ffffff'}
shade={'fur':'#8f3412','muzzle':'#b9c0c8','ear':'#a55a3f','hair':'#45170a','iris':'#141c6a','eyewhite':'#d9dde6'}
light={'fur':'#f08a3c','muzzle':'#ffffff','ear':'#efb08e','hair':'#9a4520'}
def shift(m,dx,dy):
    M=np.float32([[1,0,dx],[0,1,dy]])
    return cv2.warpAffine(m.astype(np.uint8),M,(W,H))>0
def smooth(m,r):
    b=cv2.GaussianBlur(m.astype(np.float32),(0,0),r); return b>0.5
defs=[]
body=[]
for nm in ['fur','muzzle','ear','hair','iris','eyewhite']:
    L=names.index(nm); m=clean(fill==L)&sil
    if m.sum()<50: continue
    body.append(f'<g fill="{newpal[nm]}">'+trace(m,nm).split('>',1)[1])
    # cel shadow: pixels whose up-left neighbour (toward light) at distance s is outside region -> no; we want far side from light
    s={'fur':55,'muzzle':40,'ear':30,'hair':18,'iris':22,'eyewhite':14}[nm]
    base=sil if nm=='fur' else m
    sh=m & ~shift(base,-s,-int(s*0.7))   # pixel p in shadow if p+(s,.7s) outside region
    sh=smooth(sh,6)&m
    if nm=='fur':
        mz=clean(fill==names.index('muzzle'))&sil
        cast=shift(mz,-25,70)&m&~mz
        sh=smooth(sh|cast,8)&m
    if sh.sum()>50: body.append(f'<g fill="{shade[nm]}" opacity="0.85">'+trace(sh,nm+'_sh').split('>',1)[1])
    if nm in light:
        t={'fur':14,'muzzle':10,'ear':8,'hair':7}[nm]
        hl=m & ~shift(m,t,t)
        hl=smooth(hl,3)&m
        if hl.sum()>50: body.append(f'<g fill="{light[nm]}" opacity="0.9">'+trace(hl,nm+'_hl').split('>',1)[1])
lines=clean(line,3)&(cv2.dilate(sil.astype(np.uint8),np.ones((25,25),np.uint8))>0)
lg=trace(lines,'lines',turd=15)
# keep potrace transform wrappers: trace() returns '<g transform=..>' ...; we stripped the opening tag for colored layers, need the transform
tr=open('lines.svg').read(); tr=tr[tr.index('<g'):]; tr=tr[:tr.index('>')+1]
import re
transform=re.search(r'transform="([^"]+)"',tr).group(1)
svg=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">',
 '<defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3d6" stop-opacity="0.25"/><stop offset="0.5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#2a0f30" stop-opacity="0.35"/></linearGradient>',
 f'<clipPath id="sil"><g transform="{transform}">'+trace(sil,'sil').split('>',1)[1].rsplit('</g>',1)[0]+'</g></clipPath></defs>']
svg.append(f'<g transform="{transform}">'+''.join(b.rsplit('</g>',1)[0]+'</g>' for b in body)+'</g>')
svg.append(f'<rect width="{W}" height="{H}" fill="url(#lg)" clip-path="url(#sil)" style="mix-blend-mode:multiply"/>')
svg.append('<g fill="#1b0d12">'+lg.split('>',1)[1].rsplit('</g>',1)[0].replace('<path','<path') .join(['<g transform="%s">'%transform,'</g>'])+'</g>')
svg.append('</svg>')
open(out,'w').write('\n'.join(svg))
print('ok',W,H)
