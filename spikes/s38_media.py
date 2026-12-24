# Prepares the friend-and-user made assets for the web: punches the painted holes open, and turns each song into a seamless loop.
import subprocess, numpy as np, sys
from PIL import Image
RAW, OUT = 'assets_raw/', 'web/src/media/'
def picture(n, height):
    im = Image.open(RAW+n+'.png').convert('RGBA'); a = np.asarray(im).astype(float)/255; rgb, al = a[..., :3], a[..., 3]
    mx, mn = rgb.max(-1), rgb.min(-1); sat = (mx-mn)/(mx+1e-6)
    step = lambda v, lo, hi: np.clip((v-lo)/(hi-lo), 0, 1)
    light = step(mx, .42, .72)                       # everything that is not dark leather lets the lamp through
    open_ = light*step(.62-sat, 0, .14)              # pale cream = a real hole
    glow = np.where((sat > .62)[..., None], rgb/np.maximum(mx, .01)[..., None], rgb)   # dyed skin at full brightness
    rgb = rgb*(1-light[..., None])*.75 + glow*light[..., None]
    out = np.dstack([rgb, al*(1-open_*.92)]); im = Image.fromarray((np.clip(out, 0, 1)*255).round().astype('uint8'), 'RGBA')
    x0, y0, x1, y1 = im.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox(); im = im.crop((x0, y0, x1, y1))
    # shrink with premultiplied alpha so no dark or light fringe appears
    p = np.asarray(im).astype(float)/255; p[..., :3] *= p[..., 3:]; w = round(im.width*height/im.height)
    ch = [np.asarray(Image.fromarray(p[..., i].astype('float32')).resize((w, height), Image.LANCZOS)) for i in range(4)]; al = np.clip(ch[3], 0, 1)
    q = np.dstack([np.clip(c/np.maximum(al, .003), 0, 1) for c in ch[:3]]+[al]); Image.fromarray((q*255).round().astype('uint8'), 'RGBA').save(OUT+n+'.webp', quality=88, method=6, alpha_quality=95); print(n, w, height)
def song(n, a, b, X, gain):
    # Both songs run at exactly 60 beats a minute with four beats a bar, so a and b are bar lines. X > 0 blends the bars before a into the bars before b; X = 0 lays the ring-out of the ending over the start.
    sr = 44100; y = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', RAW+n+'.mp3', '-f', 'f32le', '-ac', '2', '-ar', str(sr), '-'], capture_output=True).stdout, np.float32).reshape(-1, 2).astype(float)
    a, b = round(a*sr), round(b*sr); L = y[a:b].copy()
    if X: k = int(X*sr); t = np.linspace(0, np.pi/2, k)[:, None]; L[-k:] = y[b-k:b]*np.cos(t)**2+y[a-k:a]*np.sin(t)**2
    else: k = min(3*sr, len(y)-b); L[:k] += y[b:b+k]*np.linspace(1, 0, k)[:, None]**.5
    pad = int(.25*sr); Z = np.vstack([L[-pad:], L, L[:pad]])*10**(gain/20)   # a little of the loop on both sides, so the decoder's own padding never lands inside it
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(sr), '-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k', OUT+n+'.mp3'], input=Z.astype('float32').tobytes(), check=True)
    j = np.vstack([L[-sr:], L[:sr]]).mean(1); st = np.abs(np.diff(j)); print(f'{n}: loop {len(L)/sr:.4f}s, step at the seam {st[sr-1]:.4f}, usual step {np.median(st):.4f}, largest {st.max():.4f}')
picture('folk', 1100)
song('theme', .02, 56.02, 0, -7); song('verdict', 8.96, 56.96, 1.5, -7)
