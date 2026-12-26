# PROTOTYPE. One palette, three skies. MOOD=sun|stars|day blender -b -P sky.py -- clay <globe|island> <pct> <samples>
import bpy, sys, numpy as np
from math import *
from mathutils import Vector, Matrix, Quaternion
look,scene,pct,spp=sys.argv[-4],sys.argv[-3],int(sys.argv[-2]),int(sys.argv[-1])
G=scene=="globe"
import os; mood=os.environ.get("MOOD","sun")
BASE=dict(land=["#c9c0d8","#d8cede","#e8dde2"],sea="#7f70b4",under=["#8478b0","#4a4488"],lamp="#ffc27a",wide="#ffb080",P=2.1,amb="#5c74cc",ambs=.5,sun="#b9a0e8",suns=.5)
MOOD={
 "sun":dict(BASE,sky=["#ffc3a0","#c9749c","#43357f"],sun="#ff9f9a",suns=2.2),
 "stars":dict(BASE,sky=["#c9789a","#5c3f86","#1c1a4e"],sun="#a9bcff",suns=.8,ambs=.4),
 "day":dict(BASE,sky=["#f9c0a6","#b67aaa","#4a3f8c"],sun="#ffe0cf",suns=2.4,ambs=.42),
}[mood]
def C(h): h=h.lstrip("#"); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]; return np.array([x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c])
L={
 "clay":dict(sky=["#f6b7a0","#c97f9d","#6b5b95"],amb="#c3a8dc",ambs=.75,sun="#ffd0a8",suns=2.6,ang=14,az=-50,el=38,
   sea="#9a86c4",seaR=.75,land=["#4f9a9c","#69b3a6","#8ccab0"],under=["#8a5f8f","#5f4b80"],dawn=["#d9778a","#f39a7d","#ffc48a","#ffe3b0"],glow=.12,rough=.85,
   steps=[0,170,480],isl=[0,16,48],h=.016,soft=26,isoft=3.2,wall="#fbeee2",roof="#d8627a",win="#ffcf7a",wins=5),
 "paper":dict(sky=["#fff3cf","#bfe6df","#86c5d8"],amb="#d3ecf5",ambs=.75,sun="#fff4dc",suns=3.4,ang=3,az=-38,el=42,
   sea="#8fd0d6",seaR=.9,land=["#ffffff","#fbf7ea","#f3eeda","#e6ecd2","#d3e6cb","#bfe0c6"],under=["#e9f4ee","#8cc9c6"],dawn=["#ffd84f","#ffab3d","#ff7a4a","#f2495c"],glow=0,rough=.95,
   steps=[0,90,210,370,570,820],isl=[0,9,21,36,54,76],h=.009,soft=5,isoft=.8,wall="#ffffff",roof="#2f5f8a",win="#2f5f8a",wins=0),
 "tiles":dict(sky=["#2a9a8e","#1f5f8f","#2b2a6b"],amb="#3f63b8",ambs=.55,sun="#b9d4ff",suns=1.5,ang=8,az=-60,el=36,
   sea="#123a6b",seaR=.12,land=["#159a92","#1fb3a0","#35c9ab","#6fe0b8"],under=["#0f4f63","#1a2c5e"],dawn=["#b23a8a","#f0527a","#ff8d4f","#ffd27a"],glow=1.1,rough=.22,
   steps=[0,150,420,800],isl=[0,18,42,75],h=.013,soft=4,isoft=.6,wall="#f7e7c6",roof="#e0a83a",win="#ffd98a",wins=14),
}[look]
L.update({k:v for k,v in MOOD.items() if k not in("lamp","wide","P")}); L.update(glow=0,seaR=.38,wall="#fff3e6",roof="#c9647c",win="#ffd08a",wins=4)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
D=np.load(f"out/{scene}.npz"); d,dawn,X,Y,pts=[D[k].astype(np.float64) for k in ("ds" if look=="clay" else "d","dawn","X","Y","pts")]
n=d.shape[0]; px=abs(X[0,1]-X[0,0]); KM=6371
def sample(F,x,y): i=np.clip(((x-X[0,0])/px).round().astype(int),0,n-1); j=np.clip(((Y[0,0]-y)/px).round().astype(int),0,n-1); return F[j,i]
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
steps=L["steps"] if G else L["isl"]; soft=L["soft"] if G else L["isoft"]
edge=None
if look=="tiles":   # one column per area: exaggerated from afar, true 30 km spacing up close
    s=(135 if G else 30)/KM/sqrt(3)
    q=(sqrt(3)/3*X-Y/3)/s; r=(2/3*Y)/s; a,b=q,r; c=-a-b
    ra,rb,rc=a.round(),b.round(),c.round(); da,db,dc=abs(ra-a),abs(rb-b),abs(rc-c)
    m1=(da>db)&(da>dc); m2=~m1&(db>dc); ra=np.where(m1,-rb-rc,ra); rb=np.where(m2,-ra-rc,rb)
    cx=s*(sqrt(3)*ra+sqrt(3)/2*rb); cy=s*1.5*rb; ux,uy=X-cx,Y-cy
    hexd=np.maximum.reduce([abs(ux),abs(ux/2+uy*sqrt(3)/2),abs(ux/2-uy*sqrt(3)/2)])/(s*sqrt(3)/2)
    d=sample(d,cx,cy)+ (0 if G else 2); dawn=sample(dawn,cx,cy)
    rnd=np.modf(np.sin(ra*12.9898+rb*78.233)*43758.5453)[0]; edge=smooth(1.0,.86,hexd)
lev=sum((smooth(st,st+soft,d) if edge is None else (d>st).astype(float)) for st in steps)
top=lev.copy()
if edge is not None: top=np.where(lev>0,lev+rnd*.35+(edge-1)*.35,0)
if look=="paper" and G: top-=sum(1-smooth(-st-soft,-st,d) for st in (120,330,640))*.8
# colour
def ramp(cols,t): cols=[C(c) for c in cols]; t=np.clip(t,0,1)*(len(cols)-1); i=np.minimum(t.astype(int),len(cols)-2); f=(t-i)[...,None]; K=np.array(cols); return K[i]*(1-f)+K[i+1]*f
base=ramp(L["land"],np.clip((lev-1)/(len(steps)-1),0,1)); base*=(1+.10*(Y/np.abs(Y).max()))[...,None]
if look=="tiles": base*=(1+rnd*.22)[...,None]
w=dawn if look!="paper" else np.ceil(dawn*5-.15)/5
dc=ramp(L["dawn"],np.clip((w-.12)/.8,0,1)); mixw=smooth(.02,.32,w)[...,None] if look!="paper" else (w>.05)[...,None]*1.
col=base; em=np.zeros_like(base)
sea=np.broadcast_to(C(L["sea"]),col.shape)
if look=="paper" and G:
    sl=sum(1-smooth(-st-soft,-st,d) for st in (120,330,640))[...,None]; sea=C("#8fdcdc")*(1-sl/3)+C("#2f93bb")*(sl/3)
isl=lev>.02
if G: col=np.where(isl[...,None],col,sea)

def mat(name,rgb=None,rough=.6,emit=None,es=0,attr=False,coat=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value=rough
    if attr:
        for a,inp in (("Col","Base Color"),("Em","Emission Color")):
            nd=m.node_tree.nodes.new("ShaderNodeVertexColor"); nd.layer_name=a; m.node_tree.links.new(nd.outputs[0],b.inputs[inp])
        b.inputs["Emission Strength"].default_value=1
    else: b.inputs["Base Color"].default_value=(*rgb,1)
    if emit is not None: b.inputs["Emission Color"].default_value=(*emit,1); b.inputs["Emission Strength"].default_value=es
    b.inputs["Coat Weight"].default_value=coat
    return m
def grid(name,P,keep,colr,emi,m,flip=False):
    idx=-np.ones(n*n,int); f=keep[:-1,:-1]&keep[1:,:-1]&keep[:-1,1:]&keep[1:,1:]; j,i=np.nonzero(f); a=j*n+i
    q=np.stack([a,a+n,a+n+1,a+1],1); q=q[:,::-1] if flip else q
    used=np.unique(q); idx[used]=np.arange(len(used)); q=idx[q]
    me=bpy.data.meshes.new(name); me.vertices.add(len(used)); me.vertices.foreach_set("co",P.reshape(-1,3)[used].astype(np.float32).ravel())
    me.loops.add(q.size); me.loops.foreach_set("vertex_index",q.astype(np.int32).ravel()); me.polygons.add(len(q)); me.polygons.foreach_set("loop_start",np.arange(0,q.size,4,dtype=np.int32)); me.polygons.foreach_set("loop_total",np.full(len(q),4,np.int32))
    me.update(calc_edges=True)
    for nm,cc in (("Col",colr),("Em",emi)):
        at=me.color_attributes.new(nm,"FLOAT_COLOR","POINT"); v=np.ones((len(used),4),np.float32); v[:,:3]=cc.reshape(-1,3)[used]; at.data.foreach_set("color",v.ravel())
    if look!="tiles": me.polygons.foreach_set("use_smooth",np.ones(len(q),bool))
    o=bpy.data.objects.new(name,me); sc.collection.objects.link(o); me.materials.append(m); return o
ground=mat("ground",rough=L["rough"],attr=True,coat=.3 if look=="tiles" else 0)

# buildings: one invented set of six, read by height
W=mat("wall",C(L["wall"]),.7); R=mat("roof",C(L["roof"]),.5 if look!="tiles" else .25); N=mat("win",C(L["win"]),.5,C(L["win"]),L["wins"])
def prim(kind,M,loc,size,m,**k):
    if kind=="box": bpy.ops.mesh.primitive_cube_add(size=1)
    if kind=="cone": bpy.ops.mesh.primitive_cone_add(vertices=k.get("v",4),radius1=.5*(sqrt(2) if k.get("v",4)==4 else 1),radius2=k.get("r2",0),depth=1,rotation=(0,0,pi/4 if k.get("v",4)==4 else 0)); bpy.ops.object.transform_apply(location=False,rotation=True,scale=False)
    if kind=="cyl": bpy.ops.mesh.primitive_cylinder_add(vertices=40,radius=.5,depth=1)
    if kind=="ball": bpy.ops.mesh.primitive_uv_sphere_add(radius=.5,segments=32,ring_count=16)
    o=bpy.context.object; o.data.materials.append(m)
    if kind in("ball","cyl"): bpy.ops.object.shade_auto_smooth()
    o.matrix_world=M@Matrix.Translation(loc)@Matrix.Diagonal((*size,1))
    if kind!="ball" and look=="clay": b=o.modifiers.new("b","BEVEL"); b.width=.03; b.segments=3
NW,ND=N,mat("dark",C("#5a5f96"),.6)
def build(st,M,dim=False):
    global N; N=ND if dim else NW
    def tower(x,y,w,h,top,win=2):
        prim("box",M,(x,y,h/2),(w,w,h),W); prim("box",M,(x,y,h),(w*1.18,w*1.18,.06),W)
        if top=="cone": prim("cone",M,(x,y,h+.03+w*.55),(w*1.15,w*1.15,w*1.1),R)
        if top=="dome": prim("ball",M,(x,y,h+.03),(w,w,w*1.15),R); prim("cyl",M,(x,y,h+w*.72),(.03,.03,w*.4),R)
        for i in range(win):
            z=h*(.72-.36*i)
            prim("box",M,(x,y-w/2,z),(w*.26,.03,w*.42),N); prim("box",M,(x+w/2,y,z),(.03,w*.26,w*.42),N)
    if st==0: prim("cyl",M,(0,0,.22),(.07,.07,.44),W); prim("ball",M,(0,0,.52),(.24,.24,.24),N)
    if st==1:
        for s in(-1,1): prim("box",M,(s*.2,0,.26),(.13,.2,.52),W)
        prim("box",M,(0,0,.56),(.62,.26,.1),R); prim("ball",M,(0,0,.34),(.14,.14,.14),N)
    if st==2: prim("cone",M,(0,0,.32),(.62,.62,.64),R); prim("cone",M,(0,-.2,.16),(.2,.3,.34),N)
    if st==3: tower(0,0,.55,.55,"cone",1); prim("box",M,(-.4,.0,.14),(.3,.4,.28),W)
    if st>=4:
        tower(.1,.1,.42,1.25 if st==4 else 1.6,"cone" if st==4 else "dome",3); tower(-.32,.02,.36,.62,"dome" if st==4 else "cone",1)
        for i in range(5): prim("box",M,(-.02+i*.11,-.28,.05+i*.045),(.11,.2,.1+i*.09),W)
unit=1 if G else 2.2  # island enlarged so numbers stay sane
if G:
    r2=X**2+Y**2; k=np.sqrt(np.maximum(1-r2/4,0)); S=np.stack([X*k,Y*k,1-r2/2],-1)
    P=S*(1+top*L["h"])[...,None]; keep=(S[...,2]>-.12); grid("globe",P,keep,col,np.where(isl[...,None],em,0),ground)
    if look!="paper":
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1.0012,segments=256,ring_count=128); bpy.ops.object.shade_smooth(); o=bpy.context.object; o.data.materials.append(mat("sea",C(L["sea"]),L["seaR"]))
    for x,y,st in pts:
        r=x*x+y*y; k=sqrt(1-r/4); v=Vector((x*k,y*k,1-r/2)); up=(v+Vector((0,.95,0))).normalized(); rt=Vector((1,.0,.35)).normalized(); fw=up.cross(rt).normalized(); rt=fw.cross(up)
        t=float(sample(top,np.array(x),np.array(y))); sz=.046
        M=Matrix.Translation(v*(1+t*L["h"]-.002))@Matrix((rt,fw,up)).transposed().to_4x4()@Matrix.Scale(sz,4); build(int(st),M,x>0 and y<-.7)
else:
    Z=top*.0036*(1.5 if look=="tiles" else 1 if look=="paper" else 1.7)*(6/len(steps) if look=="clay" else 1)*unit
    rim=.018*unit; P=np.stack([X*unit,Y*unit,Z],-1); keep=isl
    if look!="tiles":  # pull the rim onto the true coastline so the edge isn't stepped
        keep=d>0; gy,gx=np.gradient(d); g=np.hypot(gx,gy)+1e-9; mv=np.where((d>0)&(d<px*KM*1.5),d/KM*unit,0); P[...,0]-=gx/g*mv; P[...,1]+=gy/g*mv
    grid("top",P,keep,col,em,ground)
    db=np.maximum(d,0); dep=rim+(.03 if look!="tiles" else .04)*unit*(np.floor(db/16+.3)/8 if look=="paper" else (db/16+(rnd*.8 if look=="tiles" else 0))/8 if look!="tiles" else (np.floor(db/16)+rnd+.4)/6)
    Q=P.copy(); Q[...,2]=-dep; uc=ramp(L["under"],dep/dep.max()); zero=np.zeros_like(uc); grid("under",Q,keep,uc,zero,ground,True)
    # skirt between top and underside
    pad=np.pad(keep,1); K=pad[1:-1,1:-1]
    j,i=np.nonzero(keep[:-1,:-1]&keep[1:,:-1]&keep[:-1,1:]&keep[1:,1:]); cell=np.zeros((n+1,n+1),bool); cell[j+1,i+1]=1
    vs,fs=[],[]
    for dj,di,a,b in ((-1,0,(0,0),(0,1)),(1,0,(1,1),(1,0)),(0,-1,(1,0),(0,0)),(0,1,(0,1),(1,1))):
        jj,ii=np.nonzero(cell[1:-1,1:-1]&~cell[1+dj:n+dj,1+di:n+di])
        A=P[jj+a[0],ii+a[1]]; B=P[jj+b[0],ii+b[1]]; A2=Q[jj+a[0],ii+a[1]]; B2=Q[jj+b[0],ii+b[1]]
        k0=sum(map(len,vs)); m=len(A); vs+= [A,B,B2,A2]; r=np.arange(m)+k0; fs.append(np.stack([r,r+m,r+2*m,r+3*m],1))
    me=bpy.data.meshes.new("skirt"); me.from_pydata(np.concatenate(vs).tolist(),[],np.concatenate(fs).tolist()); o=bpy.data.objects.new("skirt",me); sc.collection.objects.link(o); me.materials.append(mat("skirt",C(L["land"][0]),L["rough"]))
    for x,y,st in pts:
        t=float(sample(Z,np.array(x),np.array(y))); build(int(st),Matrix.Translation((x*unit,y*unit,t-.001))@Matrix.Rotation(radians(-32),4,"Z")@Matrix.Scale(.036,4),st==2 and x<-.03 and y<0)

# lamps: reach sets the height, so light falls to about a twentieth where the stay's reach ends
REACH=[30,80,200,400,650,1000]; GLOW=[.25,.45,.65,.8,.9,1]
def lamp(p,up,size,power,rgb):
    o=bpy.data.objects.new("lamp",bpy.data.lights.new("lamp","POINT")); sc.collection.objects.link(o); o.location=p+up*size; o.data.color=rgb; o.data.shadow_soft_size=size*.45; o.data.energy=power*size*size*4*pi*pi; o.visible_camera=False; o.visible_glossy=False
for x,y,st in pts:
    st=int(st); h=max(REACH[st]*1.5*.36,70)/KM*unit; blue=(not G and x<-.02 and y<0 and st in(0,2) and x<-.03) or G and x>0 and y<-.7
    rgb=C("#8fb4ff") if blue else C(MOOD["lamp"])
    if G:
        r=x*x+y*y; k=sqrt(1-r/4); v=Vector((x*k,y*k,1-r/2)); t=float(sample(top,np.array(x),np.array(y)))*L["h"]; p=v*(1+t); up=v
    else: p=Vector((x*unit,y*unit,float(sample(Z,np.array(x),np.array(y))))); up=Vector((0,0,1))
    lamp(p,up,h,GLOW[st]*4*MOOD["P"],rgb if blue else C(MOOD["wide"]))
    lamp(p,up,max(h*.45,.012),GLOW[st]*2.2*MOOD["P"],rgb)            # the reach
    lamp(p+(Vector((0,-.022,0)) if G else Vector((-.012,-.02,0))),up,.02 if G else .022,GLOW[st]*(.9 if G else 1.3)*MOOD["P"],rgb)  # the doorstep

# light, sky, camera
def aim(o,frm,to): o.location=frm; o.rotation_euler=(Vector(to)-Vector(frm)).to_track_quat("-Z","Y").to_euler()
cam=bpy.data.objects.new("cam",bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera=cam; cam.data.type="ORTHO"
sun=bpy.data.objects.new("sun",bpy.data.lights.new("sun","SUN")); sc.collection.objects.link(sun); sun.data.color=C(L["sun"]); sun.data.energy=L["suns"]; sun.data.angle=radians(L["ang"])
if G:
    cam.location=(0,-.1,6); cam.data.ortho_scale=4.75; az,el=radians(L["az"]),radians(L["el"]); aim(sun,(sin(az)*3,cos(az)*2.2,3*sin(el)),(0,0,0))
else:
    t=Vector((0,.0,0)); e=radians(54); a=radians(-14); aim(cam,t+Vector((sin(a)*cos(e),-cos(a)*cos(e),sin(e)))*5,t); cam.data.ortho_scale=1.06; az=radians(L["az"]); aim(sun,(sin(az)*3,-.5,3),(0,0,0))
if G: aim(sun,{"sun":(.75,-.8,-.12),"stars":(.6,.9,.45),"day":(-.9,-.55,.18)}[mood],(0,0,0))
else:
    q=cam.rotation_euler.to_quaternion(); aim(sun,q@Vector({"sun":(.7,-.05,-.75),"stars":(.6,.9,.3),"day":(-.9,.5,.5)}[mood])+Vector((0,0,.25 if mood=="sun" else .3)),(0,0,0))
# clay clouds
CM=mat("cloud",C("#efe3ec"),.95)
def cloud(M,s,seed):
    rg=np.random.default_rng(seed); mb=bpy.data.metaballs.new("c"); mb.resolution=.06; mb.render_resolution=.035; mb.threshold=.5; o=bpy.data.objects.new(f"cloud{seed}",mb); sc.collection.objects.link(o)
    for t,yy_,zz_,r_ in ((-1.05,0,0,.5),(-.5,.12,.22,.78),(.12,-.05,.42,.98),(.72,.1,.12,.72),(1.2,-.05,-.02,.46),(.3,-.45,0,.6),(-.35,-.4,-.05,.52)): e=mb.elements.new(); e.co=(t*(1 if seed%2 else -1),yy_+rg.uniform(-.06,.06),zz_); e.radius=r_*rg.uniform(.92,1.08)*1.15
    mb.materials.append(CM); o.matrix_world=M@Matrix.Diagonal((s*.8,s*.7,s*.7,1))
if not G:
    for i,(x,y,z,sz_) in enumerate(((-.2,-.16,-.1,.05),(.17,-.3,-.12,.06),(.2,.17,-.04,.045),(-.02,-.36,-.16,.035))): cloud(Matrix.Translation((x*unit*.5,y*unit*.5,z))@Matrix.Rotation(radians(-14),4,"Z"),sz_,i+9)
# sky and air are painted on plates in front of and behind the scene; they give no light
PW,PH=540,1170; scl=cam.data.ortho_scale; yy,xx=np.mgrid[0:PH,0:PW]; U=(xx/PW-.5)*scl*1080/2340; Vv=(yy/PH-.5)*scl; k=scl/4.75  # k: same composition in both scenes
cx,cy=(0,.1) if G else (0,.0)
tt=np.clip(Vv/scl+.5,0,1); sk=ramp(L["sky"],tt*tt*(3-2*tt)*.6+tt*.4); add=np.zeros_like(sk)
rg=np.random.default_rng(4); star=np.zeros((PH,PW))
for _ in range({"sun":150,"stars":420,"day":150}[mood]):
    x,y=rg.uniform(0,PW),PH*rg.uniform(.42 if mood!="stars" else .2,1); m=rg.power(.35); rad=.55+.9*m; f=np.clip((y/PH-.35)*1.8,0,1)
    if mood=="day": f*=np.clip((x/PW)*1.4-.1,0,1)
    x0,y0=int(x),int(y); sl=(slice(max(0,y0-6),y0+7),slice(max(0,x0-6),x0+7)); star[sl]+=np.exp(-((xx[sl]-x)**2+(yy[sl]-y)**2)/(2*rad**2))*(.15+.85*m)*f
back=sk+star[...,None]*C("#fff1e4")*.9
def disc(x,y,r,soft): return 1-smooth(r-soft,r+soft,np.hypot(U-x*k,Vv-y*k)/k)
if mood=="sun":
    sx,sy=(.62,-.66) if G else (.3,.28); r_=np.hypot(U-sx*k,Vv-sy*k)/k
    back=back+C("#ff9c78")*(.55*np.exp(-(r_/.75)**1.3))[...,None]; dd=disc(sx,sy,.42,.012)[...,None]*(.92 if True else 1); back=back*(1-dd)+ramp(["#ffa58a","#ffe2b4"],np.clip((Vv/k-sy+.42)/.84,0,1))*1.25*dd
if mood=="stars":
    mx,my=.66,1.82; m_=np.clip(disc(mx,my,.15,.006)-disc(mx-.075,my+.045,.14,.01),0,1)[...,None]; back=back*(1-m_)+C("#fff0dc")*m_+C("#8f8ae0")*(.3*np.exp(-(np.hypot(U-mx*k,Vv-my*k)/k/.4)**1.2))[...,None]
front=np.zeros_like(back)
if G:
    rho=np.hypot(U-cx,Vv-cy); ang=np.arctan2(Vv-cy,U-cx); da={"sun":-.82,"stars":.98,"day":-2.6}[mood]; toward=.5+.5*np.cos(ang-da)
    acol=C("#8c8cf0")*(1-toward[...,None]**2)+C({"sun":"#ffb08e","stars":"#a9b4ff","day":"#ffc9b0"}[mood])*(toward[...,None]**2); wt=.35+.9*toward**2
    front+=acol*(np.where(rho<1.03,np.clip((rho-.5)/.53,0,1)**4,np.exp(-np.maximum(rho-1.03,0)/.085))*.62*wt)[...,None]
else:
    mist=np.exp(-((Vv/k+.95)/.42)**2)*.22; front+=C({"sun":"#ffb39a","stars":"#7c6cc0","day":"#e6a9b4"}[mood])*mist[...,None]
def plate(img,z,additive):
    im=bpy.data.images.new("p",PW,PH,float_buffer=True,alpha=False); im.colorspace_settings.name="Linear Rec.709"; px_=np.ones((PH,PW,4),np.float32); px_[...,:3]=np.maximum(img,0); im.pixels.foreach_set(px_.ravel())
    bpy.ops.mesh.primitive_plane_add(size=1); o=bpy.context.object; o.matrix_world=cam.matrix_world@Matrix.Translation((0,0,z))@Matrix.Diagonal((scl*1080/2340*1.01,scl*1.005,1,1))
    for a_ in("visible_diffuse","visible_glossy","visible_shadow","visible_transmission","visible_volume_scatter"): setattr(o,a_,False)
    m=bpy.data.materials.new("plate"); m.use_nodes=True; n_=m.node_tree; n_.nodes.clear(); t_=n_.nodes.new("ShaderNodeTexImage"); t_.image=im; e_=n_.nodes.new("ShaderNodeEmission"); o_=n_.nodes.new("ShaderNodeOutputMaterial"); n_.links.new(t_.outputs[0],e_.inputs[0])
    if additive: tr=n_.nodes.new("ShaderNodeBsdfTransparent"); ad=n_.nodes.new("ShaderNodeAddShader"); n_.links.new(e_.outputs[0],ad.inputs[0]); n_.links.new(tr.outputs[0],ad.inputs[1]); n_.links.new(ad.outputs[0],o_.inputs[0])
    else: n_.links.new(e_.outputs[0],o_.inputs[0])
    o.data.materials.append(m)
bpy.context.view_layer.update(); plate(back,-8.5,False); plate(front,-2.5,True); cam.data.clip_end=100
wd=bpy.data.worlds.new("w"); sc.world=wd; wd.use_nodes=True; nt=wd.node_tree; bg=nt.nodes["Background"]; bg.inputs[0].default_value=(*C(L["amb"]),1); bg.inputs[1].default_value=L["ambs"]
tc=nt.nodes.new("ShaderNodeTexCoord"); sp=nt.nodes.new("ShaderNodeSeparateXYZ"); rp=nt.nodes.new("ShaderNodeValToRGB"); b2=nt.nodes.new("ShaderNodeBackground"); lp=nt.nodes.new("ShaderNodeLightPath"); mx=nt.nodes.new("ShaderNodeMixShader")
e=rp.color_ramp.elements; e[0].color=(*C(L["sky"][0]),1); e[1].color=(*C(L["sky"][2]),1); e.new(.5).color=(*C(L["sky"][1]),1); rp.color_ramp.interpolation="EASE"
for a,b in ((tc.outputs["Window"],sp.inputs[0]),(sp.outputs[1],rp.inputs[0]),(rp.outputs[0],b2.inputs[0]),(lp.outputs["Is Camera Ray"],mx.inputs[0]),(bg.outputs[0],mx.inputs[1]),(b2.outputs[0],mx.inputs[2]),(mx.outputs[0],nt.nodes["World Output"].inputs[0])): nt.links.new(a,b)
sc.render.engine="CYCLES"; cp=bpy.context.preferences.addons["cycles"].preferences; cp.compute_device_type="METAL"; cp.get_devices(); [setattr(x,"use",True) for x in cp.devices]; sc.cycles.device="GPU"
sc.cycles.samples=spp; sc.cycles.use_denoising=True; sc.cycles.max_bounces=6
sc.render.resolution_x,sc.render.resolution_y,sc.render.resolution_percentage=1080,2340,pct
sc.use_nodes=True; ct=sc.node_tree; rl=ct.nodes["Render Layers"]; gl=ct.nodes.new("CompositorNodeGlare"); gl.glare_type="BLOOM"
for k,v in (("Threshold",.8),("Strength",.24),("Size",.6)):
    if k in gl.inputs: gl.inputs[k].default_value=v
ct.links.new(rl.outputs["Image"],gl.inputs["Image"]); ct.links.new(gl.outputs["Image"],ct.nodes["Composite"].inputs["Image"])
sc.view_settings.view_transform="Khronos PBR Neutral"; sc.render.image_settings.file_format="PNG"
sc.render.filepath=f"//out/sky-{mood}-{scene}.png" if bpy.data.filepath else __import__("os").path.abspath(f"out/sky-{mood}-{scene}.png")
bpy.ops.render.render(write_still=True)
