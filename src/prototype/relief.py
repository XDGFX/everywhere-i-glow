"""PROTOTYPE. NOAA ETOPO1 (public domain), every 5 arc-minutes from ERDDAP etopo180 as NetCDF -> data/relief.webp.
python3 -I relief.py <etopo.nc> <out.webp>.  Brightness is how high a spot is for its own region, as a share of all land lying lower."""
import sys, subprocess, tempfile, numpy as np
b = open(sys.argv[1], "rb").read(); H, W = 2161, 4321; n = H*W*2
a = np.frombuffer(b[len(b)-n-(-n % 4):][:n], ">i2").reshape(H, W).astype("f4")[::-1, :-1]
v = np.sqrt(np.clip(a, 0, 6000)/6000)
lat = np.radians(np.linspace(90, -90, H)); cos = np.maximum(np.cos(lat), .03)
def blur(v, km):
    """Gaussian on the globe, wrapping east to west."""
    s = km/9.27; m = int(3*s)+1; k = np.arange(-m, m+1); g = np.exp(-(k/s)**2/2); g /= g.sum()
    P = np.pad(v, ((m, m), (0, 0)), "reflect"); n = P.shape[0]; G = np.fft.rfft(np.roll(np.pad(g, (0, n-g.size)), -m))
    v = np.fft.irfft(np.fft.rfft(P, axis=0)*G[:, None], n, axis=0)[m:m+H]; q = np.arange((W-1)//2+1)/(W-1)
    return np.fft.irfft(np.fft.rfft(v, axis=1)*np.exp(-2*(np.pi*q[None]*s/cos[:, None])**2), W-1, axis=1)
land = (a > 0).astype("f4"); soft = blur(v*land, 32)/np.maximum(blur(land, 32), .15)
near = np.sqrt(blur(soft**2*land, 800)/np.maximum(blur(land, 800), .02)); n = soft/(near*.85+.05)
on = land > 0; w = np.repeat(cos[:, None], W-1, 1)[on]; o = np.argsort(n[on]); cdf = np.cumsum(w[o]); cdf /= cdf[-1]
v = np.interp(n, n[on][o][::500], cdf[::500]); v = blur(v, 14)
OW, OH = 4096, 2048; x = ((np.arange(OW)+.5)/OW*4320) % 4320; y = (np.arange(OH)+.5)/OH*2160; x0 = x.astype(int); y0 = y.astype(int); fx = x-x0; fy = (y-y0)[:, None]; x1 = (x0+1) % 4320
r = (v[y0][:, x0]*(1-fx)+v[y0][:, x1]*fx)*(1-fy)+(v[y0+1][:, x0]*(1-fx)+v[y0+1][:, x1]*fx)*fy
r = np.clip(r*255+.5, 0, 255).astype("u1")
print("Everest-ish", a[int((90-28)*12), int((180+86.9)*12)], "Alps", a[int((90-46)*12), int((180+7.7)*12)], "Sydney sea", a[int((90+34)*12), int((180+153)*12)])
with tempfile.NamedTemporaryFile(suffix=".ppm") as t:
    t.write(f"P6\n{OW} {OH}\n255\n".encode()+np.repeat(r[..., None], 3, 2).tobytes()); t.flush(); subprocess.run(["cwebp", "-quiet", "-q", "82", "-m", "6", t.name, "-o", sys.argv[2]], check=True)
