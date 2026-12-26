# PROTOTYPE. Rasterises outlines, rounds the coasts and works out coast distance and dawn. Run: uv run --with numpy,scipy,pillow fields.py
import json, re, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
STAYS=[(30,.25),(80,.45),(200,.65),(400,.8),(650,.9),(1000,1)]
LIGHTS=[("United Kingdom",51.75,-1.26,4),("United Kingdom",55.95,-3.19,2),("Portugal",38.72,-9.14,3),("Portugal",41.15,-8.61,2),("Norway",60.39,5.32,3),("Norway",59.91,10.75,1),
 ("Italy",44.49,11.34,1),("Italy",38.12,13.36,4),("Italy",41.9,12.5,2),("Italy",39.22,9.12,0),("Morocco",31.63,-8.0,2),("Kenya",-1.29,36.82,4),("Spain",40.42,-3.7,5),("Egypt",30.04,31.24,3),("Namibia",-22.56,17.08,3),("Turkey",41.01,28.98,3),("Greece",37.98,23.73,2),("Ghana",5.6,-0.19,2),("Qatar",25.29,51.53,0),("Iceland",64.15,-21.94,2)]
def run(name,blur,down):
    g=json.load(open(f"out/{name}.json")); n=g["n"]; ids=np.zeros((n,n),np.uint8); names=[]
    for s in g["shapes"]:
        m=np.zeros((n,n),bool)
        for ring in s["d"].split("M")[1:]:
            pts=[tuple(map(float,p.split(","))) for p in ring.rstrip("Z").split("L")]
            if len(pts)<3: continue
            im=Image.new("1",(n,n)); ImageDraw.Draw(im).polygon(pts,fill=1); m^=np.array(im)
        names.append(s["name"]); ids[m]=len(names)
    km=6371/g["scale"]
    land=nd.gaussian_filter((ids>0).astype(np.float32),blur)>.5
    if name=="island":  # drop specks
        lab,k=nd.label(land); sz=nd.sum(land,lab,range(1,k+1)); land=np.isin(lab,1+np.where(sz*km*km>150)[0])
    d=np.where(land,nd.distance_transform_edt(land),-nd.distance_transform_edt(~land)).astype(np.float32)*km
    d=nd.gaussian_filter(d,1.2)
    ds=nd.gaussian_filter(np.where(nd.gaussian_filter(land.astype(np.float32),blur*2.2)>.5,1,-1).astype(np.float32),1); lm=ds>0; ds=nd.gaussian_filter((nd.distance_transform_edt(lm)-nd.distance_transform_edt(~lm)).astype(np.float32),blur*2.2)*km
    near=nd.distance_transform_edt(ids==0,return_distances=False,return_indices=True); ids=ids[near[0],near[1]]
    yy,xx=np.mgrid[0:n,0:n].astype(np.float32); X=(xx-n/2)/g["scale"]; Y=-(yy-n/2)/g["scale"]
    r=np.hypot(X,Y); c=2*np.arcsin(np.clip(r/2,0,1)); k=np.where(r>1e-6,np.sin(c)/np.maximum(r,1e-6),1)
    V=np.stack([X*k,Y*k,np.cos(c)],-1)          # unit sphere, +z towards the viewer
    la0,lo0=np.radians(g["lat"]),np.radians(g["lon"])
    def vec(la,lo):
        la,dl=np.radians(la),np.radians(lo)-lo0
        return np.array([np.cos(la)*np.sin(dl),np.cos(la0)*np.sin(la)-np.sin(la0)*np.cos(la)*np.cos(dl),np.sin(la0)*np.sin(la)+np.cos(la0)*np.cos(la)*np.cos(dl)])
    dawn=np.zeros((n,n),np.float32); pts=[]
    for cn,la,lo,st in LIGHTS:
        if cn not in names: continue
        v=vec(la,lo); reach,glow=STAYS[st]; t=np.arccos(np.clip(V@v,-1,1))*6371/(reach*1.5)
        u=np.clip((t-.35)/.65,0,1); f=glow*(1-u*u*(3-2*u)); f[ids!=names.index(cn)+1]=0; dawn=np.maximum(dawn,f)
        kk=np.sqrt(2/(1+v[2])); pts.append([v[0]*kk,v[1]*kk,st])
    s=slice(None,None,down)
    np.savez(f"out/{name}.npz",d=d[s,s],ds=ds[s,s],dawn=dawn[s,s],X=X[s,s],Y=Y[s,s],pts=np.array(pts)); print(name,km,d.max(),len(pts))
run("globe",3.2,2); run("island",7,2)
