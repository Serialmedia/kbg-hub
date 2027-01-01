"""Makes the site's black and white photos (assets/*-bw.webp, hero-*.webp, stage-wide.webp, face-*.webp) from the colour
originals beside this file.

    python3 tools/pictures/photos.py            needs numpy and opencv-python-headless

To add a person: put an upright 4:5 portrait in originals/, add it to PEOPLE and run this. The Omorfia photo takes the most work:
parked cars and passers-by are painted out, the sky is opened up above and to the left, and the lawn falls to black, where the
black part of the homepage starts."""
import os, sys
import numpy as np, cv2

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', '..', 'assets')
GRAY = np.array([.30, .50, .20], np.float32)
# original, name on the site, darkest tone, lightest tone, curve
PHOTOS = [('omo-photo', 'omo-bw', 10, 238, .92), ('kyriacou-photo', 'kyriacou-bw', 10, 246, 1.0), ('about-hall', 'hall-bw', 26, 250, 1.0), ('about-salon', 'salon-bw', 26, 250, .96), ('stage-photo', 'stage-bw', 12, 236, 1.12)]
PEOPLE = [('team-stavros', 'stavros'), ('team-georgia', 'georgia')]

rng = np.random.default_rng(4)
load = lambda name: cv2.imread(os.path.join(HERE, 'originals', name + '.jpg')).astype(np.float32)[:, :, ::-1]
levels = lambda x, lo, hi, g=1.0: 255 * np.clip((x - lo) / (hi - lo), 0, 1) ** g
def smooth(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def save(name, a, quality=80): cv2.imwrite(os.path.join(OUT, name + '.webp'), np.clip(a, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, quality]); print(name, a.shape[1], 'x', a.shape[0])

for original, name, lo, hi, curve in PHOTOS: save(name, levels(load(original) @ GRAY, lo, hi, curve))
for original, name in PEOPLE:
    a = levels(load(original) @ GRAY, 22, 250, .98)
    save(f'team-{name}-bw', cv2.resize(a, (880, 1100), interpolation=cv2.INTER_AREA))
    save(f'face-{name}', cv2.resize(a[42:1002], (240, 240), interpolation=cv2.INTER_AREA))
# the stage again, for wide screens: more black on the left, for the words
x = levels(load('stage-photo') @ GRAY, 12, 236, 1.12); x = np.concatenate([np.zeros((x.shape[0], 500), np.float32), x], 1); u = np.arange(x.shape[1])[None, :]
save('stage-wide', x * smooth(u, 500, 1130) * smooth(u, 470, 520))

# ---- Omorfia
src = load('omorfia-photo'); src[:3]=src[3]
H,W=src.shape[:2]; yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
# 1. everything left of the building and above the lawn becomes open sky
edge=np.array([[0,146],[424,146],[425,152],[431,169],[443,171],[471,203],[474,208],[500,208],[530,205.5],[560,202],[590,196.5],[620,190.5],[650,186.5],[680,182.5],[694,180.5],[700,175]],np.float32)
lim=np.interp(np.arange(H),edge[:,0],edge[:,1])[:,None]
hor=np.interp(np.arange(W),[0,60,120,180,200],[667,669,675,691,692])[None,:]; grass=cv2.GaussianBlur(rng.normal(0,1,(1,W)).astype(np.float32),(0,0),1.0)*1.6; hor=hor+grass
left=smooth(lim-xx,-.6,1.0)*smooth(hor-yy,-1.0,1.2); left[:424]=0
sky=np.array([244,244,249],np.float32); a=src*(1-left[...,None])+sky*left[...,None]
# the lawn's own top edge, where cars used to touch it
# 2. more lawn to the left (only grass is reused), under open sky
EX,UP=700,440
def pong(v,lo,hi): t=np.abs(v)%(2*(hi-lo)); return lo+np.where(t>hi-lo,2*(hi-lo)-t,t)
T=4                                                                             # the frame's first rows are a dark line
b=np.empty((H-T+UP,W+EX,3),np.float32); b[:]=sky; b[UP:,EX:]=a[T:]
tx=np.arange(EX)-EX; hx=667-8*(1-np.exp(tx/260.))+cv2.GaussianBlur(rng.normal(0,1,(1,EX)).astype(np.float32),(0,0),1.0)[0]*1.3
sx=np.clip(pong(tx*.93+14*np.sin(tx/61.),4,112),1,118).astype(int)
for k in range(EX):
    h=hx[k]; rows=np.arange(int(h),H); sr=np.clip(rows-h+hor[0,sx[k]]+2,0,H-1); r0=sr.astype(int); f=(sr-r0)[:,None]; col=a[r0,sx[k]]*(1-f)+a[np.minimum(r0+1,H-1),sx[k]]*f
    cov=np.clip(rows-h+.5,0,1)[:,None]; b[UP-T+rows,k]=col*cov+sky*(1-cov)
# soften the joins between the reused strips
# 3. the spruces carry on above the frame: whole patches of their own branches, moved up and across, joined on a ragged edge
bx=lambda y: np.interp(y,[0,60,120,200,300],[640,612,590,560,532])
X=np.arange(W); P0,P1=6,136; PH=P1-P0; V=44; step=PH-V; dx=46
b[:UP]=sky
ragged=lambda n,sd,k: cv2.GaussianBlur(rng.normal(0,1,(1,n)).astype(np.float32),(0,0),k)[0]*sd*np.sqrt(k)*1.9
patch=a[P0:P1].copy(); ys=np.arange(P0,P1); km=np.stack([smooth(X-(bx(y)-26+3*np.sin(y*.7)),0,4) for y in ys])[...,None]; patch=patch*km+sky*(1-km)
for k in range(1,int(np.ceil(UP/step))+1):
    top=UP-k*step; q=cv2.warpAffine(patch,np.float32([[1,0,dx*k],[0,1,0]]),(W,PH),borderMode=cv2.BORDER_CONSTANT,borderValue=sky.tolist()); on=cv2.warpAffine(km[...,0].astype(np.float32),np.float32([[1,0,dx*k],[0,1,0]]),(W,PH))
    cut=np.clip(PH-V*.5+ragged(W,8,2.2)+ragged(W,8,9),PH-V+5,PH-5)
    for r in range(PH):
        y=top+r
        if y>=0: m=(smooth(cut-r,-3,3)*(on[r] if y>=UP-1 or k>1 else 1))[:,None]; b[y,EX:]=q[r]*m+b[y,EX:]*(1-m)
for d in range(1,78):                                                           # the tip of the smaller one
    w=39*(1-d/78)**.8+2.5*np.sin(d*.9); c=388+d*.05; t=smooth(w-np.abs(X-c)+rng.normal(0,1.6,W),-1.2,1.2)[:,None]; b[UP-d,EX:]=b[UP-d,EX:]*(1-t)+a[min(int(d*.8)+T,H-1)]*t
b=b[:,:-8]
b=b[:UP-T+766]
TOP = UP - 300
bw = levels(b @ np.array([.34, .46, .20], np.float32), 12, 222)
wide, phone = np.round(np.clip(bw[TOP:], 0, 255)), np.round(np.clip(bw[UP-436:, EX+30:EX+830], 0, 255))
save('omorfia-bw', wide[214:1014, 905:1665])

# the lawn falls to pure black; the sky stays pure white
w = wide.astype(np.float32); H, W = w.shape
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
wall=915-(yy-752)*(28/240)                                   # the building's left edge
hor=np.zeros(W,np.float32)
for x in range(W):                                           # the lawn's top edge, found from below
    if x<884:
        col=w[900:H-4,x]; white=np.where(col>225)[0]; hor[x]=900+(white.max() if len(white) else 55)
hor[:884]=cv2.medianBlur(hor[:884].reshape(1,-1),5)[0]
start=np.where(np.arange(W)<884,hor-1,H-128.)
t=np.clip((yy-start[None,:])/(H-10-start[None,:]),0,1)
f=1-smooth(t,-.12,1.0)
f=np.where((xx<wall)&(yy<=hor[None,:]),1,f)
f=np.where(yy<start[None,:],1,f)
# the two starts meet at the wall without a step
mix=smooth(xx,884,980); base=1-smooth(np.clip((yy-(hor[883]-10))/(H-10-(hor[883]-10)),0,1),-.12,1.0); base=np.where(yy<hor[883]-10,1,base)
f=np.where(xx>=884,base*(1-mix)+f*mix,f)
out=w*f; out[-7:]=0
save('hero-wide', out)
p = phone.astype(np.float32); d = p.shape[0] - H; k = np.ones_like(p); k[d:] = f[:, 730:730+p.shape[1]]; p = p * k; p[-7:] = 0
save('hero-phone', p)
