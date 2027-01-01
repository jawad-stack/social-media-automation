"""Toon 3D renderer: runs on any CPU, no GPU, no Blender, no AI images. The C part is in data.bin (compiled + source)."""
import os,sys,math,ctypes as C,zipfile,subprocess,tempfile,hashlib,numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont
HERE=os.path.dirname(os.path.abspath(__file__));MF=48
def data_dir():
    """unpack data.bin once into a cache folder"""
    b=os.path.join(HERE,'data.bin')
    if not os.path.exists(b):return os.path.join(HERE,'data')
    k=hashlib.md5(open(b,'rb').read()).hexdigest()[:10];d=os.path.join(tempfile.gettempdir(),'desi-toon-'+k)
    if not os.path.exists(d+'/ok'):
        t=d+f'.{os.getpid()}';zipfile.ZipFile(b).extractall(t);open(t+'/ok','w').close()
        try:os.rename(t,d)
        except OSError:pass
    return d
DATA=data_dir()
def _lib():
    src=os.path.join(DATA,'toon.c') if os.path.exists(os.path.join(DATA,'toon.c')) else os.path.join(HERE,'toon.c');h=hashlib.md5(open(src,'rb').read()).hexdigest()[:10];so=os.path.join(tempfile.gettempdir(),f'toon-{h}.so')
    if not os.path.exists(so):
        t=so+f'.{os.getpid()}'
        for cc in(['gcc'],['cc'],['clang'],[sys.executable,'-m','ziglang','cc']):
            for arch in(['-march=native'],[]):
                try:
                    if subprocess.run([*cc,'-O3',*arch,'-ffast-math','-fPIC','-shared','-o',t,src,'-lm'],capture_output=True).returncode==0:os.replace(t,so);break
                except FileNotFoundError:break
            if os.path.exists(so):break
        else:
            p=os.path.join(DATA,'toon.so')
            if not os.path.exists(p):raise SystemExit('No C compiler. Run: pip install ziglang')
            so=p
    return C.CDLL(so)
L=_lib();FP=C.POINTER(C.c_float);IP=C.POINTER(C.c_int);UP=C.POINTER(C.c_ubyte);f_=C.c_float;i_=C.c_int
L.r_new.restype=C.c_void_p;L.r_new.argtypes=[i_,i_,i_];L.r_begin.argtypes=[C.c_void_p,FP,f_,f_,f_,f_];L.r_add.argtypes=[C.c_void_p,FP,i_,IP,IP,IP,i_];L.r_shbegin.argtypes=[C.c_void_p,FP];L.r_shadd.argtypes=[C.c_void_p,FP,i_,IP,IP,i_,FP]
L.r_shade.argtypes=[C.c_void_p,FP,FP,FP,FP,UP,FP,i_,i_];L.r_ink.argtypes=[C.c_void_p,FP,FP,FP,UP,i_,i_];L.r_tex.argtypes=[C.c_void_p,i_,UP,i_,i_];L.r_blend.argtypes=[C.c_void_p,FP,i_,IP,i_,FP,FP,i_,i_,i_,f_];L.r_count.argtypes=[C.c_void_p,IP,i_]
F=lambda a:a.ctypes.data_as(FP);I=lambda a:a.ctypes.data_as(IP)
def V(*a):return np.array(a,'f8')
def nrm(v):
    v=np.asarray(v,'f8');return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
def hexc(c):
    """'#rrggbb' or (r,g,b) 0..1"""
    if isinstance(c,str):c=c.lstrip('#');return tuple(int(c[i:i+2],16)/255 for i in(0,2,4))
    return tuple(float(x) for x in c)
def sm(a,b,x):t=np.clip((np.asarray(x,'f8')-a)/(b-a),0,1);return t*t*(3-2*t)
def lerp(a,b,t):return a+(b-a)*t
def rx(a):c,s=math.cos(a),math.sin(a);return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def ry(a):c,s=math.cos(a),math.sin(a);return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def rz(a):c,s=math.cos(a),math.sin(a);return np.array([[c,-s,0],[s,c,0],[0,0,1]])
def frame(z,up=(0,1,0)):
    """rotation whose third column points along z, second near up"""
    z=nrm(z);x=np.cross(up,z)
    if np.linalg.norm(x)<1e-4:x=np.cross((0,0,1),z) if abs(z[2])<.9 else V(1,0,0)
    x=nrm(x);return np.stack([x,np.cross(z,x),z],1)
KIND={'plain':0,'eye':1,'face':2,'tex':3,'flat':4}
PAT={None:0,'bands':1,'stripes':2,'checks':3,'dots':4,'leheriya':5,'blotch':6,'flower':7,'tiles':8,'bricks':9,'wood':10,'hair':11,'worn':12,'shutter':13,'diagonal':14}
class Mats:
    actor=False
    def __init__(s):s.M=[];s.K={};s.tex=[]
    def __call__(s,color='#ffffff',color2=None,pat=None,scale=1.,emis=0.,spec=0.,kind='plain',tex=0,line=True,floor=0.,shadow=True,rim=None,p=None,px=1.):
        rim=(.12 if s.actor else 0) if rim is None else rim;c=hexc(color);d=hexc(color2) if color2 is not None else tuple(x*.7 for x in c)
        r=np.zeros(MF,'f4');r[:16]=[*c,*d,PAT[pat],scale,emis,spec,KIND[kind],tex,0 if line else 1,floor,0 if shadow else 1,rim]
        if p is not None:r[16:16+len(p)]=p
        r[47]=px;k=r.tobytes();i=s.K.get(k)
        if i is None:i=s.K[k]=len(s.M);s.M.append(r)
        return i
    def arr(s):return np.asarray(s.M,'f4') if s.M else np.zeros((1,MF),'f4')
class Geo:
    """a pile of triangles: vertices (x y z nx ny nz u v), faces, material, outline id"""
    def __init__(s,mats,oid=1):s.m=mats;s.v=[];s.f=[];s.fm=[];s.fo=[];s.n=0;s.oid=oid;s.top=oid;s.soft=[];s.glow=[]
    def new(s):s.top+=1;return s.top
    def put(s,P,N,UV,Fc,mat,oid=None):
        P=np.asarray(P,'f4').reshape(-1,3);k=len(P);a=np.concatenate([P,np.asarray(N,'f4').reshape(-1,3),np.asarray(UV,'f4').reshape(-1,2)],1);Fc=np.asarray(Fc,'i4').reshape(-1,3)
        s.v.append(a);s.f.append(Fc+s.n);s.fm.append(np.full(len(Fc),mat,'i4'));o=s.new() if oid is None else oid;s.fo.append(np.full(len(Fc),o,'i4'));s.n+=k;return o
    def grid(s,P,mat,uv=None,wrap=False,oid=None,flip=False,cap=(0,0)):
        """surface from a (rows,cols,3) grid of points; wrap closes the columns"""
        P=np.asarray(P,'f8');m,n=P.shape[:2]
        if wrap:du=np.roll(P,-1,1)-np.roll(P,1,1)
        else:du=np.gradient(P,axis=1)
        dv=np.gradient(P,axis=0);N=np.cross(du,dv);l=np.linalg.norm(N,axis=-1,keepdims=True)
        if (l<1e-9).any():
            for r_,q in((0,1),(m-1,m-2)):
                if l[r_].min()<1e-9:N[r_]=np.mean(nrm(N[q]),0)
        N=nrm(N)*(-1 if flip else 1)
        if uv is None:
            u=np.linspace(0,1,n,endpoint=not wrap) if not wrap else np.linspace(0,1,n+1)[:-1];uv=np.stack(np.meshgrid(u,np.linspace(0,1,m)),-1)
        uv=np.asarray(uv,'f8')
        if wrap:P=np.concatenate([P,P[:,:1]],1);N=np.concatenate([N,N[:,:1]],1);e=uv[:,:1].copy();e[...,0]=uv[:,-1:,0]+(uv[:,-1:,0]-uv[:,-2:-1,0]);uv=np.concatenate([uv,e],1);n+=1
        i=(np.arange(m-1)[:,None]*n+np.arange(n-1)).ravel();Fc=np.concatenate([np.stack([i,i+1,i+n],1),np.stack([i+1,i+n+1,i+n],1)])
        o=s.put(P,N,uv,Fc,mat,oid)
        for c,r_,sg in((cap[0],0,-1),(cap[1],m-1,1)):
            if c:
                R=P[r_];ctr=R[:-1].mean(0);nn=nrm(np.cross(R[1]-ctr,R[n//4+1]-ctr));d=ctr-P[1 if r_==0 else m-2].mean(0);nn=nn if nn@d>0 else -nn
                q=np.arange(n-1);s.put(np.concatenate([R,ctr[None]]),np.tile(nn,(n+1,1)),np.zeros((n+1,2)),np.stack([q,q+1,np.full(n-1,n)],1),mat if c==1 else c,o)
        return o
    def tube(s,pts,rad,mat,n=12,oid=None,cap=(1,1),up=(0,0,1),uvs=(1,1),round_=True):
        """tube through points; rad = number, list, or (N,2) for flat tubes"""
        P=np.asarray(pts,'f8');R=np.asarray(rad,'f8');k=len(P)
        if R.ndim==0:R=np.full((k,2),float(R))
        if R.ndim==1:R=np.stack([R,R],1)
        T=nrm(np.gradient(P,axis=0));x=np.cross(up,T[0]);x=nrm(x) if np.linalg.norm(x)>1e-3 else nrm(np.cross((0,1,0.01),T[0]));X=[x]
        for t in T[1:]:x=X[-1]-t*(X[-1]@t);X.append(nrm(x))
        X=np.array(X);Y=np.cross(T,X);L_=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))])
        if round_:   # rounded ends
            a=[];
            for e,sg in((0,-1),(k-1,1)):
                if cap[0 if e==0 else 1]:
                    r=R[e].mean();z=[(math.sin(q),math.cos(q)) for q in(.35,.75,1.1,1.4)];z=z if sg>0 else z[::-1];a.append(([P[e]+T[e]*sg*r*u*.8 for u,_ in z],[R[e]*c for _,c in z],[T[e]]*4,[X[e]]*4,[Y[e]]*4,[L_[e]+sg*r*u*.8 for u,_ in z]))
                else:a.append(None)
            pre,post=a;cat=lambda q,j:np.concatenate([x for x in(np.array(pre[j]) if pre else None,q,np.array(post[j]) if post else None) if x is not None]);P=cat(P,0);R=cat(R,1);X,Y=cat(X,3),cat(Y,4);L_=cat(L_,5)
        th=np.linspace(0,2*math.pi,n,endpoint=False);G=P[:,None]+X[:,None]*(np.cos(th)[None,:,None]*R[:,None,:1])+Y[:,None]*(np.sin(th)[None,:,None]*R[:,None,1:])
        uv=np.stack(np.broadcast_arrays(th[None]/(2*math.pi)*uvs[0],L_[:,None]*uvs[1]),-1);return s.grid(G,mat,uv,True,oid,cap=(cap[0],cap[1]))
    def ball(s,c,r,mat,R=None,n=16,m=10,oid=None,uvs=(1,1)):
        r=np.broadcast_to(np.asarray(r,'f8'),3);t=np.linspace(-math.pi/2,math.pi/2,m)[:,None];p=np.linspace(0,2*math.pi,n,endpoint=False)[None];D=np.stack(np.broadcast_arrays(np.cos(t)*np.cos(p),np.sin(t),-np.cos(t)*np.sin(p)),-1)*r
        if R is not None:D=D@np.asarray(R).T
        uv=np.stack(np.broadcast_arrays(p/(2*math.pi)*uvs[0],np.sin(t)*.5*uvs[1]),-1);return s.grid(D+np.asarray(c),mat,uv,True,oid)
    def box(s,c,size,mat,R=None,oid=None,uvs=1.,b=0.,one=True):
        """box with centre c and full size; b = bevel. mat may be a dict of faces: top bottom front back left right rest"""
        c=np.asarray(c,'f8');h=np.asarray(size,'f8')/2;R=np.eye(3) if R is None else np.asarray(R);o=s.new() if oid is None else oid
        for a,sg,nm in((0,1,'right'),(0,-1,'left'),(1,1,'top'),(1,-1,'bottom'),(2,1,'front'),(2,-1,'back')):
            mt=mat.get(nm,mat.get('rest')) if isinstance(mat,dict) else mat
            if mt is None:continue
            u,v={0:(2,1),1:(0,2),2:(0,1)}[a];q=[]
            for i,j in((-1,-1),(1,-1),(1,1),(-1,1)):p=np.zeros(3);p[a]=sg*h[a];p[u]=i*(h[u]-b);p[v]=j*(h[v]-b);q.append(p)
            q=np.array(q);n=np.zeros(3);n[a]=sg;us={(0,1):-1,(2,-1):-1}.get((a,sg),1);vs=-1 if a==1 else 1
            tx=isinstance(mat,dict) and nm in mat and s.m.M[mt][10]==3
            uv=np.stack([(q[:,u]*us/(2*h[u])+.5),(q[:,v]*vs/(2*h[v])+.5)],1) if tx else np.stack([q[:,u]*us,q[:,v]*vs],1)*uvs
            s.put(q@R.T+c,np.tile(R@n,(4,1)),uv,[[0,1,2],[0,2,3]],mt,o)
        if b>0:
            mt=mat.get('rest',next(iter(mat.values()))) if isinstance(mat,dict) else mat;rr=b
            for a in range(3):
                u,v=[k for k in range(3) if k!=a]
                for i in(-1,1):
                    for j in(-1,1):
                        q=[];N=[]
                        for k in(-1,1):
                            for w,(e1,e2) in enumerate(((1,0),(0,1))):
                                p=np.zeros(3);p[a]=k*(h[a]-b);p[u]=i*(h[u]-(0 if e1 else b));p[v]=j*(h[v]-(0 if e2 else b));q.append(p);n=np.zeros(3);n[u]=i*e1;n[v]=j*e2;N.append(nrm(n+.35*np.array([0 if z==a else (i if z==u else j) for z in range(3)])))
                        s.put(np.array(q)@R.T+c,np.array(N)@R.T,np.array(q)[:,[u,v]]*uvs,[[0,1,2],[1,3,2]],mt,o)
        return o
    def cyl(s,a,b,r,mat,n=20,oid=None,r2=None,cap=(1,1),uvs=(1,1)):
        return s.tube([a,lerp(V(*a),V(*b),.5),b],[r,(r+(r if r2 is None else r2))/2,r if r2 is None else r2],mat,n,oid,cap,uvs=uvs,round_=False)
    def quad(s,p,mat,oid=None,uv=((0,0),(1,0),(1,1),(0,1))):
        p=np.asarray(p,'f8');n=nrm(np.cross(p[1]-p[0],p[2]-p[0]));return s.put(p,np.tile(n,(4,1)),uv,[[0,1,2],[0,2,3]],mat,oid)
    def lathe(s,c,prof,mat,n=20,R=None,oid=None,uvs=(1,1)):
        """profile [(radius,height)...] spun round the vertical axis"""
        p=np.asarray(prof,'f8');t=np.linspace(0,2*math.pi,n,endpoint=False);D=np.stack([p[:,:1]*np.cos(t),np.repeat(p[:,1:],n,1),-p[:,:1]*np.sin(t)],-1)
        if R is not None:D=D@np.asarray(R).T
        uv=np.stack(np.broadcast_arrays(t[None]/(2*math.pi)*uvs[0],p[:,1:]*uvs[1]),-1);return s.grid(D+np.asarray(c),mat,uv,True,oid)
    def veil(s,P,col,al,add=False):
        """see-through surface from a grid; al = alpha number or (rows,cols) array"""
        P=np.asarray(P,'f4');m,n=P.shape[:2];a=np.zeros((m*n,8),'f4');a[:,:3]=P.reshape(-1,3);a[:,3:6]=np.broadcast_to(np.asarray(col,'f4'),(m,n,3)).reshape(-1,3) if np.ndim(col)>1 else hexc(col);a[:,6]=np.broadcast_to(np.asarray(al,'f4'),(m,n)).ravel()
        i=(np.arange(m-1)[:,None]*n+np.arange(n-1)).ravel();s.soft.append((a,np.concatenate([np.stack([i,i+1,i+n],1),np.stack([i+1,i+n+1,i+n],1)]).astype('i4'),add))
    def beam(s,a,b,r0,r1,col,al=.35,n=16):
        """light cone from a to b"""
        a,b=V(*a),V(*b);R=frame(b-a);t=np.linspace(0,2*math.pi,n+1);k=np.linspace(0,1,7);P=np.array([lerp(a,b,q)+(R[:,0]*np.cos(t)[:,None]+R[:,1]*np.sin(t)[:,None])*lerp(r0,r1,q) for q in k]);s.veil(P,col,np.repeat((al*(1-k)**1.5)[:,None],n+1,1),True)
    def halo(s,p,size,col,al=1.):s.glow.append((V(*p),float(size),hexc(col),float(al)))
    def xform(s,R,t):
        """turn and move everything in the pile"""
        R=np.asarray(R,'f8');t=np.asarray(t,'f8')
        for a in s.v:a[:,:3]=(a[:,:3]@R.T+t);a[:,3:6]=a[:,3:6]@R.T
        for q in s.soft:q[0][:,:3]=q[0][:,:3]@R.T+t
        s.glow=[(p@R.T+t,z,c,a) for p,z,c,a in s.glow];return s
    def bake(s):
        if not s.v:return np.zeros((0,8),'f4'),np.zeros((0,3),'i4'),np.zeros(0,'i4'),np.zeros(0,'i4')
        return np.ascontiguousarray(np.concatenate(s.v)),np.ascontiguousarray(np.concatenate(s.f)),np.ascontiguousarray(np.concatenate(s.fm)),np.ascontiguousarray(np.concatenate(s.fo))
FONT={}
def font(size,name='latin'):
    k=(round(size),name)
    if k not in FONT:FONT[k]=ImageFont.truetype(os.path.join(DATA,f'baloo-{name}.ttf'),k[0])
    return FONT[k]
def fontfor(t):return 'deva' if any('\u0900'<=c<='\u097f' for c in t) else 'latin'
class Tex:
    """pictures for boards, screens, plates: drawn with code"""
    def __init__(s):s.names={};s.arr=[]
    def add(s,name,im):
        a=np.ascontiguousarray(np.asarray(im.convert('RGB'),'u1'))
        if name in s.names:i=s.names[name];s.arr[i]=a
        else:i=s.names[name]=len(s.arr);s.arr.append(a)
        if i>=64:raise SystemExit('too many different boards/screens (64 max)')
        return i
    def board(s,name,text,size=(512,256),bg='#f2f2ee',fg='#1a1a22',sub=None,border=None):
        W,H=size;im=Image.new('RGB',size,tuple(int(255*x) for x in hexc(bg)));d=ImageDraw.Draw(im);cv=lambda c:tuple(int(255*x) for x in hexc(c))
        if border:d.rectangle([0,0,W-1,H-1],outline=cv(border),width=max(4,H//24))
        L_=text.split('\n');h=H*(.62 if sub else .82)/len(L_);y=H*.06
        for t in L_:
            z=h*1.02
            while font(z,fontfor(t)).getlength(t)>W*.88 and z>8:z*=.94
            d.text((W/2,y+h/2),t,font=font(z,fontfor(t)),fill=cv(fg),anchor='mm');y+=h
        if sub:
            z=H*.17
            while font(z,fontfor(sub)).getlength(sub)>W*.86 and z>8:z*=.94
            d.text((W/2,H*.82),sub,font=font(z,fontfor(sub)),fill=cv(border or fg),anchor='mm')
        return s.add(name,im)
def look(eye,at,roll=0):
    f=nrm(np.asarray(at,'f8')-eye);r=np.cross(f,(0,1,0));r=nrm(r) if np.linalg.norm(r)>1e-4 else V(1,0,0);u=np.cross(r,f);c,s=math.cos(roll),math.sin(roll);r,u=r*c+u*s,u*c-r*s
    return np.stack([r,u,f])
class Stage:
    """draws one frame"""
    def __init__(s,W,H,ss=1.5,smap=1536):
        s.W,s.H=W,H;s.w,s.h=int(round(W*ss)),int(round(H*ss));s.ss=ss;s.R=L.r_new(s.w,s.h,smap);s.out=np.zeros((s.h,s.w,3),'u1');s.z=np.zeros((s.h,s.w),'f4')
        y,x=np.mgrid[0:H,0:W];q=((x/W-.5)**2+(y/H-.5)**2*.9);s.vig=(1-.42*sm(.12,.62,q*1.5))[...,None].astype('f4')
    def draw(s,geos,mats,cam,env,tex=None,t=0.):
        """cam: eye,at,fov(vertical deg),roll ; env: see world.py"""
        eye=np.asarray(cam['eye'],'f8');Rv=look(eye,cam['at'],cam.get('roll',0));Vm=np.concatenate([Rv,(-Rv@eye)[:,None]],1).astype('f4');f=.5*s.h/math.tan(math.radians(cam.get('fov',35))/2);s.V,s.f=Vm,f
        B=[g.bake() if isinstance(g,Geo) else g for g in geos];M=mats.arr()
        L.r_begin(s.R,F(Vm),f,s.w/2,s.h/2,cam.get('near',.06))
        for i,a in enumerate(tex.arr if tex else []):L.r_tex(s.R,i,a.ctypes.data_as(UP),a.shape[1],a.shape[0])
        for v,fc,fm,fo in B:
            if len(fc):L.r_add(s.R,F(v),len(v),I(fc),I(fm),I(fo),len(fc))
        Ls=[l for l in env.get('lights',[]) if l.get('power',1)>0];Ls=sorted(Ls,key=lambda l:(not l.get('shadow'),not l.get('people'),np.linalg.norm(np.asarray(l.get('pos',eye))-eye)-3*l.get('power',1)))[:8];A=np.zeros((8,16),'f4')
        for i,l in enumerate(Ls):
            d=nrm(l.get('dir',(0,-1,0)));ty={'sun':0,'lamp':1,'spot':2}[l['type']];cn=l.get('cone',40);p=l.get('power',1);A[i,:15]=[ty,*l.get('pos',(0,0,0)),*d,*(np.array(hexc(l['color']))*p),l.get('range',8),math.cos(math.radians(cn)),math.cos(math.radians(cn*l.get('core',.6))),1 if(i==0 and l.get('shadow')) else 0,1 if l.get('people') else 0]
        if Ls and Ls[0].get('shadow'):
            l=Ls[0];d=nrm(l.get('dir',(0,-1,0)))
            if l['type']=='sun':
                q=np.asarray(env.get('focus',cam['at']),'f8');r=env.get('shadowR',6.);Q=look(q-d*20,q);S=np.eye(4);S[0,:3]=Q[0]/r;S[1,:3]=Q[1]/r;S[2,:3]=Q[2]/40;S[0,3]=-Q[0]@(q-d*20)/r;S[1,3]=-Q[1]@(q-d*20)/r;S[2,3]=-Q[2]@(q-d*20)/40
            else:
                p=np.asarray(l['pos'],'f8');Q=look(p,p+d+(1e-4,0,0));k=1/math.tan(math.radians(min(l.get('cone',70)*1.12,82)));far=l.get("range",8)*1.3;nn_=.35;S=np.zeros((4,4));S[0,:3]=Q[0]*k;S[0,3]=-Q[0]@p*k;S[1,:3]=Q[1]*k;S[1,3]=-Q[1]@p*k;S[3,:3]=Q[2];S[3,3]=-Q[2]@p;a=far/(far-nn_);S[2,:3]=Q[2]*a;S[2,3]=(-Q[2]@p)*a-nn_*a
                S[2]=S[2]
            S=S.astype('f4');L.r_shbegin(s.R,F(S))
            for v,fc,fm,fo in B:
                if len(fc):L.r_shadd(s.R,F(v),len(v),I(fc),I(fm),len(fc),F(M))
        E=np.zeros(64,'f4');E[0]=len(Ls);E[1:4]=hexc(env.get('ambU','#33406b'));E[4:7]=hexc(env.get('ambD','#221c33'));E[7:10]=hexc(env.get('fog','#101a44'));E[10]=env.get('fogD',0.);E[11:14]=hexc(env.get('skyT','#070b26'));E[14:17]=hexc(env.get('skyH','#16225a'));E[17]=env.get('stars',.02);E[18:21]=nrm(env.get('moonDir',(.4,.5,-1)));E[21]=env.get('moon',0);E[22:25]=hexc(env.get('moonC','#e8ecff'));E[25:28]=hexc(env.get('ink','#120b12'));E[28]=env.get('line',1.5)*s.h/ (1920 if s.H>s.W else 1080)*1.0*(1.25 if s.H>s.W else 1.);E[29]=t;E[30]=env.get('expo',1.);E[31]=env.get('fogS',2.);E[32]=env.get('soft',.12);E[33]=0 if env.get('sky',True) else 1;E[34]=env.get('clouds',0.)
        ey=eye.astype('f4');L.r_shade(s.R,F(M),F(E),F(A),F(ey),s.out.ctypes.data_as(UP),F(s.z),0,s.h)
        o=s.out.copy();L.r_ink(s.R,F(M),F(E),F(s.z),o.ctypes.data_as(UP),0,s.h)
        im=cv2.resize(o,(s.W,s.H),interpolation=cv2.INTER_AREA) if s.ss!=1 else o
        im=im.astype('f4')/255
        soft=[q for g in geos if isinstance(g,Geo) for q in g.soft]+list(env.get('soft_',[]))
        for add in(False,True):
            Q=[q for q in soft if q[2]==add]
            if not Q:continue
            if add:
                b=np.zeros((s.H//2,s.W//2,3),'f4')
                for v,fc,_ in Q:L.r_blend(s.R,F(v),len(v),I(fc),len(fc),F(b),F(s.z),1,s.W//2,s.H//2,1/(2*s.ss))
                im+=cv2.resize(cv2.GaussianBlur(b,(0,0),3),(s.W,s.H))
            else:
                im=np.ascontiguousarray(im)
                for v,fc,_ in Q:L.r_blend(s.R,F(v),len(v),I(fc),len(fc),F(im),F(s.z),0,s.W,s.H,1/s.ss)
        q4=(s.W//4,s.H//4);g=np.zeros((q4[1],q4[0],3),'f4');yy,xx=np.mgrid[0:q4[1],0:q4[0]];any_=False
        for p,sz,c,al in [h for G in geos if isinstance(G,Geo) for h in G.glow]+list(env.get('halo',[])):
            c3=Rv@(np.asarray(p,'f8')-eye)
            if c3[2]<.1:continue
            x=(s.w/2+f*c3[0]/c3[2])/s.ss;y=(s.h/2-f*c3[1]/c3[2])/s.ss;r=f*sz/c3[2]/s.ss
            if x<-r*2 or y<-r*2 or x>s.W+r*2 or y>s.H+r*2:continue
            vis=0
            for a,b in((0,0),(.25,0),(-.25,0),(0,.25),(0,-.25)):
                i,j=int((x+a*r*.5)*s.ss),int((y+b*r*.5)*s.ss)
                if 0<=i<s.w and 0<=j<s.h:vis+=s.z[j,i]>c3[2]-max(.12,sz*.35)
                else:vis+=.6
            vis/=5
            if vis<=0:continue
            d2=((xx*4+2-x)**2+(yy*4+2-y)**2)/max(r,1)**2;g+=((np.exp(-d2*2.2)*.75+np.exp(-d2*22)*.55)*al*vis)[...,None]*np.array(hexc(c),'f4');any_=True
        sm4=cv2.resize(im,q4,interpolation=cv2.INTER_AREA);br=np.maximum(sm4-.86,0)*1.2;br=cv2.GaussianBlur(br,(0,0),5)
        if any_:br=br+g
        up=cv2.resize(br,(s.W,s.H));im=1-(1-np.minimum(im,1))*(1-np.minimum(up,1))
        im*=1-(1-s.vig)*env.get('vig',1.);gr=env.get('grade')
        if gr is not None:im=im*np.array(gr,'f4')
        return (np.clip(im,0,1)*255+.5).astype('u1')
    def seen(s,n=4000):
        h=np.zeros(n,'i4');L.r_count(s.R,I(h),n);return h/(s.w*s.h)
