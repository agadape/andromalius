# Carves the code-drawn puppets in the manner of the real one (folk.webp): grain, a pale cut edge, dotted chisel lines that follow the outline, brass rivets.
import cv2, numpy as np, sys
from PIL import Image
from scipy import ndimage as nd
SRC, OUT = sys.argv[1]+'/', sys.argv[2]+'/'
rs = np.random.default_rng(7); GOLD, PALE = np.array([1, .71, .24]), np.array([1, .87, .6])
def carve(n, lines, size, step, rivets=(), k=600, scale=1.):
    a = np.asarray(Image.open(SRC+n+'.png').convert('RGBA')).astype(float)/255; rgb, al = a[..., :3].copy(), a[..., 3].copy(); h, w = al.shape
    lab, cnt = nd.label(nd.binary_dilation(al > .02)); al[lab != 1+np.argmax(np.bincount(lab.ravel())[1:])] = 0   # nothing floats beside the leather
    dark = (al > .5) & (rgb.max(-1) < .25); body = nd.binary_fill_holes(al > .5); D = nd.distance_transform_edt(body)
    g = sum(cv2.resize(rs.random((h//s+2, w//s+2)), (w, h), interpolation=cv2.INTER_CUBIC)*q for s, q in [(2, .5), (5, .3), (22, .2)]); g = (g-g.mean())/g.std()
    hide = np.array([.075, .032, .034])[None, None]*(1+g[..., None]*.3); rim = np.clip(1-(D-1)/4.5, 0, 1)[..., None]*dark[..., None]; hide = hide*(1-rim*.8)+np.array([.27, .14, .07])*rim*.8
    m = nd.gaussian_filter(dark.astype(float), .8)[..., None]*dark[..., None]; rgb = rgb*(1-m)+np.clip(hide, 0, 1)*m
    ink = np.zeros((h, w), np.uint8); hole = ink.copy(); taken = np.zeros((h, w), bool)
    for i, (d, open_) in enumerate(lines):
        lv = (D >= d).astype(np.uint8); cs, _ = cv2.findContours(lv, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
        for c in cs:
            p = c[:, 0].astype(float); L = np.r_[0, np.cumsum(np.hypot(*np.diff(np.vstack([p, p[:1]]), axis=0).T))]; N = int(L[-1]//step)
            if N < 6: continue
            for t in np.arange(N)*L[-1]/N:
                j = min(np.searchsorted(L, t), len(p)-1); X, Y = p[j]; r = size*(1 if i == 0 else .82)
                if not (0 <= Y < h and 0 <= X < w): continue
                y0, y1, x0, x1 = int(max(0, Y-r*2.6)), int(Y+r*2.6)+1, int(max(0, X-r*2.6)), int(X+r*2.6)+1
                if (~dark[y0:y1, x0:x1] & body[y0:y1, x0:x1]).any() or taken[y0:y1, x0:x1].any(): continue
                cv2.circle(hole if open_ else ink, (int(X*16), int(Y*16)), int(r*16), 255, -1, cv2.LINE_AA, 4); taken[int(Y), int(X)] = True
    v = ink[..., None]/255.; rgb = rgb*(1-v)+GOLD*v; o = hole/255.; rgb = rgb*(1-o[..., None])+PALE*o[..., None]; al *= 1-o*.9
    yy, xx = np.mgrid[:h, :w]
    for X, Y, r in rivets:   # in puppet units, like the drawing code
        cx, cy, R = w/2+X*k, h/2+Y*k, r*k; q = np.hypot(xx-cx, yy-cy); disc = np.clip(R*2.1-q, 0, 1)[..., None]*(al > .02)[..., None]; rgb = rgb*(1-disc)+np.array([.06, .025, .03])*disc; al = np.maximum(al, disc[..., 0]*body)
        ring = np.clip(1.6-abs(q-R*2.1), 0, 1)[..., None]*.7; rgb = rgb*(1-ring)+np.array([.3, .16, .08])*ring; b = np.clip(R-q, 0, 1)[..., None]; s = np.clip(1-np.hypot(xx-cx+R*.3, yy-cy+R*.35)/(R*1.5), 0, 1)[..., None]; rgb = rgb*(1-b)+(np.array([.62, .42, .18])+s*np.array([.38, .42, .5]))*b
    im = Image.fromarray((np.clip(np.dstack([rgb, al]), 0, 1)*255).round().astype('uint8'), 'RGBA'); im.save(OUT+n+'.webp', quality=86, method=6, alpha_quality=92); return im
sh = [(-.27, -.29, .017), (.24, -.27, .017)]
A = [carve('maker', [(13, 1), (34, 0)], 2.9, 11.5, sh), carve('lord', [(12, 0), (30, 1), (46, 0)], 2.9, 11, sh)]
B = [carve('arm', [(17, 1)], 3.6, 17, [(0, -.40, .014), (0, .33, .013)], 1000), carve('hand', [(15, 1)], 3.4, 16, [(0, -.41, .014)], 1000), carve('head', [(11, 1), (27, 0)], 3, 12, k=130), carve('jaw', [(10, 1)], 2.8, 12, k=130)]
f = Image.open(OUT+'folk.webp'); bg = Image.new('RGBA', (2300, 1380), (247, 190, 100, 255)); x = 0
for im in A: bg.alpha_composite(im, (x, 0)); x += 700
bg.alpha_composite(f, (x+150, 140)); x += 560; y = 0
for im in B: im = im.resize((im.width//2, im.height//2)); bg.alpha_composite(im, (min(x, 2300-im.width), y)); y += im.height if im.height < 480 else 0; x += 160 if im.height >= 480 and im.width < 300 else 0
bg.convert('RGB').resize((1150, 690), Image.LANCZOS).save(SRC+'sheet.png'); bg.crop((0, 0, 1400, 1380)).convert('RGB').save(SRC+'close.png')
