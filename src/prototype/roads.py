"""PROTOTYPE. Natural Earth 10m roads (public domain) -> data/roads.bin.  python3 -I roads.py <folder with ne_10m_roads.*> <out>
Each road: uint8 rank (0 big .. 2 small), uint16 points, then int16 lon/lat pairs in 1/180 and 1/360 degree-ish steps."""
import struct, sys, collections
src, out = sys.argv[1:3]
db = open(f"{src}/ne_10m_roads.dbf", "rb").read(); n, head, rec = struct.unpack("<IHH", db[4:12]); fields = []; p = 32; at = 1
while db[p] != 13: name = db[p:p+11].split(b"\0")[0].decode(); ln = db[p+16]; fields.append((name, at, ln)); at += ln; p += 32
F = {a.lower(): (b, c) for a, b, c in fields}
get = lambda i, k: db[head + i*rec + F[k][0]: head + i*rec + F[k][0] + F[k][1]].decode("utf8", "replace").strip()
def slim(pts, eps):
    keep = {0, len(pts)-1}; st = [(0, len(pts)-1)]
    while st:
        a, b = st.pop(); (ax, ay), (bx, by) = pts[a], pts[b]; dx, dy = bx-ax, by-ay; L = dx*dx+dy*dy; m = 0; mi = None
        for i in range(a+1, b):
            x, y = pts[i]; t = max(0, min(1, ((x-ax)*dx+(y-ay)*dy)/L)) if L else 0; d = (x-ax-t*dx)**2+(y-ay-t*dy)**2
            if d > m: m, mi = d, i
        if m > eps*eps: keep.add(mi); st += [(a, mi), (mi, b)]
    return [pts[i] for i in sorted(keep)]
sh = open(f"{src}/ne_10m_roads.shp", "rb").read(); p = 100; i = 0; kinds = collections.Counter(); buf = bytearray(); total = 0; regions = collections.Counter()
while p < len(sh):
    size = struct.unpack(">I", sh[p+4:p+8])[0]*2; b = p+8; p = b+size; k = i; i += 1
    if struct.unpack("<I", sh[b:b+4])[0] == 0: continue
    kind = get(k, "type"); kinds[kind] += 1
    if "Ferry" in kind or kind == "Track": continue
    rank = 0 if "Major" in kind or "Beltway" in kind or get(k, "expressway") == "1" else 1 if "Secondary" in kind or "Bypass" in kind else 2
    np_, nt = struct.unpack("<II", sh[b+36:b+44]); parts = list(struct.unpack(f"<{np_}I", sh[b+44:b+44+4*np_]))+[nt]; q = b+44+4*np_
    xy = struct.unpack(f"<{nt*2}d", sh[q:q+16*nt])
    for a, z in zip(parts, parts[1:]):
        pts = slim([(xy[2*j], xy[2*j+1]) for j in range(a, z)], .03)
        if len(pts) < 2: continue
        total += len(pts); buf += struct.pack("<BH", rank, len(pts)) + b"".join(struct.pack("<hh", round(x*182), round(y*364)) for x, y in pts)
        x, y = pts[0]; regions["Aus" if 112<x<155 and -45<y<-10 else "NZ" if x>165 and y<-33 else "Europe" if -11<x<30 and 35<y<72 else "Japan" if 129<x<146 and 30<y<46 else "Vietnam" if 102<x<110 and 8<y<24 else "rest"] += len(pts)
open(out, "wb").write(buf); print(kinds.most_common(9), "points", total, "KB", len(buf)//1024, dict(regions))
