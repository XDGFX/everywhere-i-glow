# PROTOTYPE. Single scattering (Rayleigh, Mie, ozone) through a spherical atmosphere, sunlight dimmed and reddened on its way in.
# Final pastel air: pastel globe -.36 .4 -.84 20 7 .5 7 ; pastel island -.12 .06 -1 5 4 .6 10
# uv run --with numpy,scipy,pillow atmos.py ; the air is thickened so it can be seen at this size, everything else is physical.
import numpy as np, sys
from scipy.ndimage import map_coordinates
from PIL import Image
W,H=540,1170; OZ=1.0
BR=np.array([5.802,13.558,33.1])*1e-3; BM=3.996e-3; BMe=4.44e-3; BO=np.array([.650,1.881,.085])*1e-3  # per km
def solve(name,cx,cy,rad,sun,thick,dens,mie,expo,steps=80):
    """cx,cy,rad: planet on screen in pixels, y up. thick: how many times deeper the air is. dens: optical density against real."""
    km=6371/thick; top=1+130/km; S=np.array(sun,float); S/=np.linalg.norm(S)
    def rho(h):  # h in real km
        return np.exp(-h/8),np.exp(-h/1.2),np.maximum(0,1-np.abs(h-25)/15)
    # optical depth towards the sun, by height and sun angle
    nr,nm=200,400; r=1+(top-1)*np.linspace(0,1,nr)**2; mu=np.linspace(-1,1,nm); R,M=np.meshgrid(r,mu,indexing="ij")
    b=R*M; dist=-b+np.sqrt(np.maximum(b*b-R*R+top*top,0)); hit=(M<0)&(R*R*(1-M*M)<1)
    od=np.zeros((3,nr,nm)); n=160
    for i in range(n):
        t=dist*(i+.5)/n; rr=np.sqrt(R*R+t*t+2*R*M*t); d=rho(np.maximum(rr-1,0)*km)
        for k in range(3): od[k]+=d[k]*dist/n*km
    # soft shadow edge: how far the ray clears the ground
    clear=np.where(M<0,(R*np.sqrt(np.maximum(1-M*M,0))-1)*km,99); vis=np.clip(clear/1.5+.5,0,1)
    yy,xx=np.mgrid[0:H,0:W]; X=(xx+.5-cx)/rad; Y=(yy+.5-cy)/rad; q=X*X+Y*Y
    zt=np.sqrt(np.maximum(top*top-q,0)); zb=np.where(q<1,np.sqrt(np.maximum(1-q,0)),-zt); L=zt-zb
    col=np.zeros((H,W,3)); acc=np.zeros((3,H,W)); c=-S[2]   # looking along -z
    pr=3/(16*np.pi)*(1+c*c); g=.78; pm=3/(8*np.pi)*(1-g*g)*(1+c*c)/((2+g*g)*(1+g*g-2*g*c)**1.5)
    for i in range(steps):
        z=zt-L*(i+.5)/steps; rr=np.sqrt(q+z*z); m=(X*S[0]+Y*S[1]+z*S[2])/rr; d=rho(np.maximum(rr-1,0)*km); ds=L/steps*km
        for k in range(3): acc[k]+=d[k]*ds*.5
        idx=[np.sqrt(np.clip((rr-1)/(top-1),0,1))*(nr-1),(np.clip(m,-1,1)+1)/2*(nm-1)]
        o=[map_coordinates(od[k],idx,order=1) for k in range(3)]; v=map_coordinates(vis,idx,order=1)
        tau=dens*(BR*(acc[0]+o[0])[...,None]+mie*BMe*(acc[1]+o[1])[...,None]+OZ*BO*(acc[2]+o[2])[...,None]/dens)
        col+=np.exp(-tau)*(v*ds)[...,None]*dens*(BR*pr*d[0][...,None]+mie*BM*pm*d[1][...,None])
        for k in range(3): acc[k]+=d[k]*ds*.5
    T=np.exp(-dens*(BR*acc[0][...,None]+mie*BMe*acc[1][...,None]+OZ*BO*acc[2][...,None]/dens)); T[L<=0]=1
    np.savez(f"out/air-{name}.npz",col=(col*expo).astype(np.float32),T=T.astype(np.float32),rad=rad)
    s=col*expo; s=1-np.exp(-s*1.2); Image.fromarray((np.clip(s,0,1)[::-1]**(1/2.2)*255).astype(np.uint8)).save(f"out/air-{name}.png")
gr=W/(5.55*1080/2340)  # pixels per globe radius in the globe scene
if __name__=="__main__":
    # name scene sunx suny sunz thick density haze exposure
    n,sc=sys.argv[1:3]; a=list(map(float,sys.argv[3:]))
    if sc=="globe": solve("globe-"+n,W/2,H/2+gr*.1,gr,a[:3],*a[3:7])
    else: solve("island-"+n,W/2,-W*2.0,W*2.55,a[:3],*a[3:7])
