"""PROTOTYPE. NOAA ETOPO1 (public domain), every 5 arc-minutes from ERDDAP etopo180 as NetCDF -> data/relief.webp.
python3 -I relief.py <etopo.nc> <out.webp>.  Brightness is sqrt(height / 6000 m), a little softened."""
import sys, subprocess, tempfile, numpy as np
b = open(sys.argv[1], "rb").read(); H, W = 2161, 4321; n = H*W*2
a = np.frombuffer(b[len(b)-n-(-n % 4):][:n], ">i2").reshape(H, W).astype("f4")[::-1, :-1]
v = np.sqrt(np.clip(a, 0, 6000)/6000)
def blur(v, s):
    lat = np.cos(np.radians(np.linspace(90, -90, H))); k = np.arange(-8, 9); g = np.exp(-(k/s)**2/2); g /= g.sum(); v = sum(w*np.pad(v, ((8, 8), (0, 0)), "edge")[8+i:8+i+H] for i, w in zip(k, g)); out = np.empty_like(v); f = np.fft.rfft(v, axis=1); q = np.arange(f.shape[1])/(W-1)
    for y in range(H): out[y] = np.fft.irfft(f[y]*np.exp(-2*(np.pi*q*s/max(lat[y], .03))**2), W-1)
    return out
v = blur(v, 1.5)
OW, OH = 4096, 2048; x = ((np.arange(OW)+.5)/OW*4320) % 4320; y = (np.arange(OH)+.5)/OH*2160; x0 = x.astype(int); y0 = y.astype(int); fx = x-x0; fy = (y-y0)[:, None]; x1 = (x0+1) % 4320
r = (v[y0][:, x0]*(1-fx)+v[y0][:, x1]*fx)*(1-fy)+(v[y0+1][:, x0]*(1-fx)+v[y0+1][:, x1]*fx)*fy
r = np.clip(r*255+.5, 0, 255).astype("u1")
print("Everest-ish", a[int((90-28)*12), int((180+86.9)*12)], "Alps", a[int((90-46)*12), int((180+7.7)*12)], "Sydney sea", a[int((90+34)*12), int((180+153)*12)])
with tempfile.NamedTemporaryFile(suffix=".ppm") as t:
    t.write(f"P6\n{OW} {OH}\n255\n".encode()+np.repeat(r[..., None], 3, 2).tobytes()); t.flush(); subprocess.run(["cwebp", "-quiet", "-q", "82", "-m", "6", t.name, "-o", sys.argv[2]], check=True)
