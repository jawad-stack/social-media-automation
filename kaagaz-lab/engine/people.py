"""Desi people: every seed is a new person. Big sphere-like head, vector eyes and mouth, real fingers, layered Indian clothes."""
import math,random,numpy as np
from render import V,nrm,hexc,sm,lerp,rx,ry,rz,frame,Geo
SKIN=['#f0b27f','#e6a06b','#d98f5b','#c97f4c','#b56d3f','#9c5a33','#844a2b','#e9a877','#cf8550','#a86339']
HAIR=['#1b1210','#221511','#2b1a13','#15100f','#33201a'];EYES=['#5a3418','#4a2a14','#6b4020','#3a2212','#7a4c22','#56401c']
BRIGHT=['#e0457b','#d8342f','#f29c1f','#1f8a70','#2a5fd0','#7a3fb0','#e8661b','#159ca8','#c2185b','#5b8c1a','#f0b429','#b3261e','#0f766e','#9d2f6f']
SOFT=['#f2e3c6','#f6d9dd','#d6e6f2','#e4f0d5','#fbe6b2','#e8dcf4','#ffffff'];DEEP=['#1f2a4d','#3a2138','#243b2f','#4a2320','#2d2d36','#17344f','#402c1c']
MEN=['#2f5d50','#7b3f2a','#35507a','#6b6f3a','#8a2f3b','#3f6b8a','#b5712a','#4c4570','#1f6f5f','#98402c','#c98a2c','#55606e']
ROLES={
 'papa':dict(sex='m',age=48,h=1.70,fat=.35,hair=['side','receding','bald'],face=['mus_thick','mus_thin','mus_beard'],top=['sweater','shirt','halfshirt','kurta_short'],low=['trousers'],glasses=.35),
 'mummy':dict(sex='f',age=42,h=1.60,fat=.25,hair=['bun','braid','lowbun'],top=['saree','suit','suit'],bindi=1,jewel=1,sindoor=.7),
 'didi':dict(sex='f',age=21,h=1.60,fat=0,hair=['highbun','pony','open','braid','bob'],top=['hoodie','kurti','tee','jacket','suit'],bindi=.2),
 'chhota':dict(sex='m',age=11,h=1.32,fat=.05,hair=['spiky','bowl','curly','side'],top=['tee','hoodie','school','halfshirt'],low=['shorts','jeans']),
 'chhoti':dict(sex='f',age=9,h=1.24,fat=.05,hair=['twobraids','pony','bob'],top=['frock','tee','school_f','kurti'],low=['jeans']),
 'dadi':dict(sex='f',age=72,h=1.50,fat=.22,hair=['bun'],hairc='#d9d6d2',top=['saree'],bindi=.5,jewel=.6,glasses=.8,pallu=.6),
 'dada':dict(sex='m',age=74,h=1.60,fat=.1,hair=['bald','receding'],hairc='#e4e2de',face=['mus_white','beard_white','mus_beard'],top=['kurta','kurta'],low=['dhoti','pajama'],extra=['vest','shawl',None],glasses=.7,head=['pagdi','topi',None,None]),
 'ladka':dict(sex='m',age=23,h=1.72,fat=0,hair=['spiky','side','curly','undercut','manbun'],face=['none','stubble','beard_short'],top=['hoodie','tee','jacket','halfshirt','kurta_short'],low=['jeans','joggers']),
 'ladki':dict(sex='f',age=22,h=1.61,fat=0,hair=['open','bob','pony','braid'],top=['kurti','tee','jacket','suit','hoodie']),
 'bahu':dict(sex='f',age=26,h=1.61,fat=.05,hair=['open','braid','lowbun'],top=['saree','lehenga','suit'],bindi=1,jewel=1,sindoor=1),
 'aunty':dict(sex='f',age=50,h=1.56,fat=.6,hair=['bun','bob','lowbun'],top=['suit','saree','nighty'],bindi=1,jewel=1,glasses=.3),
 'uncle':dict(sex='m',age=54,h=1.68,fat=.75,hair=['bald','receding','side'],face=['mus_thick','mus_thin','none'],top=['halfshirt','baniyan','kurta'],low=['trousers','lungi','pajama'],glasses=.4),
 'guard':dict(sex='m',age=45,h=1.70,fat=.25,hair=['side'],face=['mus_thick','mus_thin'],top=['guard'],low=['uniform'],head=['cap']),
 'police':dict(sex='m',age=38,h=1.76,fat=.15,hair=['side'],face=['mus_thin','mus_thick','none'],top=['police'],low=['khaki'],head=['pcap']),
 'police_f':dict(sex='f',age=32,h=1.66,fat=.05,hair=['lowbun'],top=['police'],low=['khaki'],head=['pcap']),
 'delivery':dict(sex='m',age=25,h=1.70,fat=0,hair=['side','spiky'],face=['none','stubble'],top=['delivery'],low=['jeans'],head=['dcap',None],extra=['bigbag']),
 'dukaandar':dict(sex='m',age=50,h=1.66,fat=.6,hair=['receding','bald'],face=['mus_thick','mus_thin'],top=['kurta','halfshirt'],low=['pajama','trousers'],extra=['vest','gamcha',None]),
 'baba':dict(sex='m',age=68,h=1.66,fat=0,hair=['long'],hairc='#cfcac4',face=['beard_long'],top=['kurta'],low=['dhoti'],extra=['shawl'],tilak=1),
 'doctor':dict(sex='f',age=36,h=1.64,fat=.05,hair=['lowbun','pony'],top=['coat'],low=['trousers'],glasses=.6),
 'mazdoor':dict(sex='m',age=36,h=1.68,fat=0,hair=['side','curly'],face=['stubble','mus_thin'],top=['baniyan','halfshirt'],low=['lungi','trousers'],extra=['gamcha'])}
# lid top, lid tilt(+ angry), lid bottom, iris, pupil, brow raise, brow angle(+ angry), brow arch, mouth curve(+ smile), width, open, frown, lip
MOOD={'normal':(.78,0,-1.05,.50,.52,0,0,.35,.05,.30,0,0,1),'happy':(.86,0,-.62,.52,.58,.25,-.05,.6,.42,.38,.02,0,1),'laugh':(.55,-.05,-.42,.50,.55,.45,-.1,.7,.45,.42,.30,0,1),
 'fear':(1.3,-.1,-1.2,.40,.36,.75,-.55,.35,-.22,.30,.10,.35,.9),'shock':(1.3,0,-1.2,.36,.34,1.0,-.15,.8,-.05,.20,.26,0,.9),'angry':(.50,.42,-.80,.47,.45,-.45,.85,.05,-.22,.30,.02,1,.9),
 'sad':(.52,-.34,-1.0,.52,.55,.25,-.75,.15,-.32,.26,0,.4,1),'cry':(.36,-.42,-.70,.52,.55,.40,-.95,.15,-.40,.33,.16,.6,1),'worry':(.98,-.18,-1.1,.48,.48,.42,-.6,.25,-.16,.26,.015,.4,1),
 'smirk':(.42,.10,-.70,.48,.5,.12,.25,.4,.22,.28,0,0,1),'think':(.60,.06,-.9,.48,.5,.15,.2,.4,-.06,.20,0,.3,1),'sleepy':(.08,-.06,-1.0,.50,.5,.0,-.2,.3,-.03,.24,0,0,1),
 'determined':(.62,.24,-.86,.49,.48,-.18,.55,.1,-.05,.28,0,.7,.9),'pain':(-.35,.1,-.2,.5,.5,-.1,.5,.1,-.30,.36,.20,1,1),'relief':(-.55,-.05,-.8,.5,.5,.3,-.3,.5,.18,.26,.05,0,1),'taunt':(.40,.02,-.85,.48,.5,.42,.0,.7,-.05,.22,0,0,1),'dead_eyes':(.70,.0,-1.05,.34,.4,-.1,.1,.1,.04,.30,0,0,1),'evil':(.55,.34,-.6,.42,.38,.05,.75,.4,.34,.40,.05,.6,.9)}
#            thumb index middle ring little spread
HAND={'relax':(.35,.28,.34,.40,.46,.0),'open':(.05,.02,.0,.02,.05,.8),'flat':(.25,.02,.02,.02,.03,.1),'fist':(.9,1,1,1,1,0),'point':(.8,.0,1,1,1,0),'grip':(.7,.72,.74,.76,.78,0),'claw':(.4,.5,.5,.5,.52,.7),'phone':(.35,.55,.60,.64,.68,.1),'pinch':(.62,.66,.3,.25,.2,.2),'ok':(.62,.68,.1,.05,.05,.4),'rest':(.3,.15,.17,.2,.24,.15)}
class Person:
    def __init__(s,name,spec):
        role=spec.get('role','ladka');b=dict(ROLES[role]);b.update({k:v for k,v in spec.items() if k!='role'});r=random.Random(f"{spec.get('seed',1)}-{role}");s.name,s.role,s.r,s.b=name,role,r,b
        one=lambda k,d=None:(r.choice(b[k]) if isinstance(b.get(k),list) else b.get(k,d));yes=lambda k:r.random()<float(b.get(k,0))
        s.f=b['sex']=='f';s.age=b['age'];s.H=b['h']*r.uniform(.975,1.025);kid=s.age<14;s.S=s.H/1.65 if not kid else s.H/1.50;s.kid=kid;s.fat=max(0,b.get('fat',0)+r.uniform(-.08,.12))
        s.skin=hexc(b.get('skin') or r.choice(SKIN));s.hairc=hexc(one('hairc') or ('#8d8782' if 55<s.age<66 else r.choice(HAIR)));s.eyec=hexc(b.get('eyes') or r.choice(EYES))
        s.style=one('hair','side');s.top=one('top','tee');s.low=one('low','jeans');s.fh=one('face','none') if not s.f else 'none';s.headw=one('head');s.extra=one('extra')
        for k,a in(('hairstyle','style'),('wear','top'),('lower','low'),('facehair','fh'),('headwear','headw')):
            if k in spec:setattr(s,a,spec[k])
        s.glasses=yes('glasses') if not isinstance(b.get('glasses'),str) else b['glasses'];s.glassup=r.random()<.45 and s.style in('bald','receding');s.bindi=yes('bindi');s.jewel=yes('jewel');s.sindoor=yes('sindoor');s.pallu=yes('pallu');s.tilak=b.get('tilak',0)
        s.nath=s.f and s.jewel and r.random()<.45;s.mole=r.choice([0,0,0,.34,-.34,.25]);s.lipc=hexc(b.get('lips') or (r.choice(['#c2453f','#b8323f','#c75a4a','#a8323a','#cc4b5e']) if s.f and s.age>13 else r.choice(['#b3654a','#a8573f','#9b4f3b'])))
        # head shape: round, long, square, pear, heart
        w,h,j,ck=r.choice([(1.03,1.0,.06,.04),(.97,1.05,.12,.02),(1.02,1.02,.02,.0),(.99,1.02,.0,.08),(1.03,1.0,.16,.03),(1.06,.98,.08,.07)]);s.hw,s.hh,s.jaw,s.cheek=w*.136*r.uniform(.98,1.03),h*.150,j+(.05 if s.f else 0),ck+.05*s.fat
        if kid:s.hw*=1.03;s.hh*=.97;s.jaw*=.9
        s.hd=s.hw*.98;s.ex=.058*r.uniform(.95,1.04);s.ey=.012+r.uniform(-.004,.008);s.er=(.0425*r.uniform(.95,1.05)*(1.04 if s.f or kid else .96)*(.92 if s.age>60 else 1),.046*r.uniform(.95,1.05)*(1.02 if s.f or kid else .95)*(.90 if s.age>60 else 1));s.et=r.uniform(-.05,.05)-(.04 if s.f else 0)
        s.nose=(r.uniform(.8,.95) if s.f or kid else r.uniform(1.0,1.45),r.choice([0,0,1]),r.uniform(-.004,.006));s.brow=(r.uniform(.0052,.0068) if s.f else r.uniform(.0085,.0125))*(.8 if kid else 1)*(1.15 if s.age>60 and not s.f else 1);s.browl=r.uniform(.92,1.08)
        q=list(BRIGHT if s.f or kid else MEN);r.shuffle(q);s.c1=hexc(b.get('c1') or q[0]);s.c2=hexc(b.get('c2') or (r.choice(SOFT) if r.random()<.6 else q[1]));s.c3=hexc(b.get('c3') or r.choice(DEEP));s.c4=hexc(b.get('c4') or q[2]);s.pt=b.get('pattern') or r.choice([None,None,'dots','flower','leheriya','bands'] if s.f else [None,None,None,'checks','stripes','bands']);s.pt2=r.choice(['blotch','dots','leheriya','flower','bands']);s.shoe=hexc(r.choice(['#d8342f','#f2f2f2','#2a5fd0','#23232b','#6b4226']));s.phase=r.uniform(0,9);s.seed=r.random()*99;s._hd()
    def surf(s,x,y,o=0.):
        """point on the front of the head for x,y in metres from the head centre"""
        yy=np.clip(np.asarray(y,'f8')/s.hh,-.999,.999);k=np.sqrt(1-yy*yy);w=s.wid(yy);xx=np.clip(np.asarray(x,'f8')/(s.hw*w+1e-9),-.999*k,.999*k);z=np.sqrt(np.maximum(1-yy*yy-xx*xx,0))*s.hd*s.dep(yy);p=np.stack(np.broadcast_arrays(x,y,z),-1);n=nrm(p/np.array([s.hw**2,s.hh**2,s.hd**2]));return p+n*o,n
    def wid(s,y):return 1-s.jaw*sm(-.1,1.0,-y)-.05*sm(.3,1,y)+s.cheek*np.exp(-((y+.32)/.28)**2)
    def dep(s,y):return 1-.10*sm(.2,1.,-y)
    def dirs(s,n=56,m=36):
        t=np.linspace(-math.pi/2,math.pi/2,m)[:,None];p=np.linspace(0,2*math.pi,n,endpoint=False)[None]+math.pi;c=np.cos(t);return np.stack(np.broadcast_arrays(np.sin(p)*c,np.sin(t),np.cos(p)*c),-1)
    def onhead(s,D,k=0.):
        """D unit directions -> points; k = thickness in metres"""
        w=s.wid(D[...,1]);P=np.stack([D[...,0]*s.hw*w,D[...,1]*s.hh,D[...,2]*s.hd*np.where(D[...,2]>0,s.dep(D[...,1]),1.02)],-1);return P+nrm(P/np.array([s.hw**2,s.hh**2,s.hd**2]))*np.asarray(k)[...,None] if np.ndim(k) else P+nrm(P/np.array([s.hw**2,s.hh**2,s.hd**2]))*k
    def _hd(s):
        D=s.dirs();s.HP=s.onhead(D);th=np.arctan2(D[...,0],D[...,2]);s.HUV=np.stack([th*.86,D[...,1]],-1);p=np.linspace(0,2*math.pi,96,endpoint=False)+math.pi;s.az1=np.where(p>math.pi,p-2*math.pi,p)
        r=s.r;az=s.az1;a=np.abs(np.degrees(az));st=s.style;fr=r.uniform(.46,.56);line=np.interp(a,[0,25,48,66,80,95,115,180],[fr,fr-.01,fr-.10,.16,.0,-.26,-.48,-.62]);side=r.choice([-1,1])*r.uniform(.25,.45);s.part=side
        if s.f:line=np.interp(a,[0,20,45,66,82,98,118,180],[fr+.08,fr+.02,fr-.12,.10,-.05,-.22,-.45,-.66]);p=0 if r.random()<.6 else side;s.part=p;line=line+.13*np.exp(-((az-p)/.16)**2)
        elif st in('side','undercut'):line=line+.07*np.exp(-((az-side)/.18)**2)-.05*sm(.0,.7,az*-np.sign(side))*(a<60)
        if st=='receding':line=np.interp(a,[0,16,34,58,78,95,115,180],[.62,.70,.80,.36,.02,-.26,-.46,-.62])
        if st=='bowl':line=np.interp(a,[0,60,80,95,115,180],[.40,.34,.08,-.20,-.42,-.58])
        top=np.ones_like(line)
        if st=='bald':line=np.interp(a,[0,74,84,95,115,180],[-.02,-.02,-.10,-.26,-.44,-.60]);top=np.interp(a,[0,72,80,95,130,180],[-.02,-.02,.22,.34,.44,.50])
        s.line=line;K=np.concatenate([[0,0,.03],np.linspace(.07,1,24)])[:,None]**1.0;el=np.arcsin(np.clip(line,-.999,.999))+(np.arcsin(np.clip(top,-1,1))-np.arcsin(np.clip(line,-.999,.999)))*K;el=np.sin(el);az=np.broadcast_to(az,el.shape);s.az,s.el=az,el
        th=np.full_like(el,.013)
        if st=='side':th=th+.013*sm(.35,.8,el)*(1+.7*np.sin(az*2-side))
        if st=='spiky':th=th+.020*sm(.4,.85,el)
        if st=='undercut':th=.004+.030*sm(.30,.62,el)
        if st=='manbun':th=th+.004*np.sin(az*14)*sm(.2,.5,el)
        if st=='curly':th=th+.022+.008*np.sin(az*9+el*7)*np.cos(el*15+az*3)
        if st=='bowl':th=th+.012*sm(-.2,.3,el)
        if s.f and st in('open','bob'):th=th+.012*sm(-.2,.6,el)
        if s.f:th=th+.0025*np.sin(az*22+el*6)
        lip=np.array([-.012,.35,.80]+[1]*(len(K)-3))[:,None];s.HT=np.where(lip<0,-.012,th*lip)
        if st=='bald':z=np.minimum(1,(1-K)/.12);s.HT=np.where(K>=1,-.012,s.HT*np.clip(z,0,1))*1.0;s.HT=np.where((top-line)<.03,-.012,s.HT)
        s.HD=np.stack([np.sin(az)*np.sqrt(np.maximum(0,1-el*el)),el,np.cos(az)*np.sqrt(np.maximum(0,1-el*el))],-1);s.HU=np.stack([az*2.2,el],-1)
        if s.kid:s.lines=0
    # ---------------------------------------------------------------- drawing
    def head(s,g,R,c,x):
        """R rotation, c centre, x = face state"""
        m=g.m;S=s.hs;A=lambda P:(np.asarray(P)*S)@R.T+c;mo=x['mood'];G=lambda P,mat,**k:g.grid(A(P),mat,**k)
        lid,tilt,bot,iris,pup,brr,bra,brc,cur,wid,op,frown,lipk=mo;op=max(op*(1-x['tk']),x['open']);wd=wid*lerp(1,x['wide'],x['tk']);old=float(sm(46,72,s.age))
        dec=np.zeros(30);opu,opd=op*.42,op*.85;lt=(.034 if s.f else .022)*lipk;kb=1 if s.bindi else 0
        dec[:16]=[0,-.50+.02*(s.jaw>.25),wd,opu,opd,cur*(1-.4*x['tk']),lt,lt*1.35,*s.lipc,.075 if op>.06 else .05,x.get('skew',0),(.42 if s.f or s.kid else .22),old*.9+(.12 if s.age>38 else 0),{'stubble':.75,'beard_short':.5}.get(s.fh,0)*(1 if s.age>17 else 0)]
        dec[11]=.085;dec[16]=.062 if kb else(.05 if s.tilak else 0);dec[17]=(2 if s.tilak and not s.f else 0);dec[18]=.42;dec[19]=frown;dec[20:23]=hexc('#d4141c') if not s.tilak else hexc('#f08a1c');dec[23]=s.mole;dec[24]=1 if s.age>80 else 0
        if s.b.get('bindistyle')=='long':dec[17]=1
        sk=m(s.skin,kind='face',p=dec,px=s.hh*S,spec=.05);skp=m(s.skin,spec=.05);HP=s.HP.copy();dr=op*.040*sm(-.35,-1.,s.HUV[...,1]);HP[...,1]-=dr;s.hid=ho=g.grid(A(HP),sk,uv=s.HUV,wrap=True)
        blink=x['blink'];er=s.er;faceup=s.surf
        for sd in(-1,1):
            p,n=faceup(sd*s.ex,s.ey,-.004);n=nrm(n*[.62,.5,1]);E=frame(n);E=E@rz(-sd*s.et);q=np.linspace(0,1,9)[:,None];t=np.linspace(0,2*math.pi,40,endpoint=False)[None];ux,uy=q*np.cos(t),q*np.sin(t);dome=np.sqrt(np.maximum(1-(q*.96)**2,0))*.0145-.002
            P=np.stack(np.broadcast_arrays(ux*er[0],uy*er[1],dome),-1)@E.T+p;top=lerp(lid,-1.02,blink)+(.0 if s.age<55 else -.12);gx,gy=x['gaze'];gx=np.clip(gx,-.46,.46);gy=np.clip(gy,-.4,.42)
            pp=[gx,gy,iris*(1.04 if s.f or s.kid else 1),pup,top if top<.98 else 1.6,lerp(bot,-.92,blink) if bot>-1 else -1.6,tilt*(1-blink),*s.eyec,*[min(1,c_*1.02) for c_ in s.skin],sd,x.get('red',0),(.115 if s.f and s.age>13 else .05 if s.f else 0)]
            em=m('#ffffff',kind='eye',p=pp,px=er[0]*S,rim=.05);G(P[::-1],em,uv=np.stack(np.broadcast_arrays(ux,uy),-1)[::-1],wrap=True)
            if s.f and s.age>13 and blink<.9:   # lash wing
                a=math.radians(38);w=np.array([[math.cos(a+k)*er[0]*z,math.sin(a+k)*er[1]*z,.006] for k,z in((-.10,.97),(.06,1.30),(.20,.98))])*[sd,1,1];w=w@E.T+p;g.put(A(w),np.tile(R@n,(3,1)),np.zeros((3,2)),[[0,1,2]],m('#120a0c',line=False),g.top)
            # eyebrow
            k=np.linspace(-1,1,9);bx=sd*(s.ex+.002+k*.040*s.browl);by=s.ey+er[1]+.017+.014*brr+(1-k*k)*.011*brc*1.3+k*.0165*bra*1.0-(.004 if s.f else 0);by=np.minimum(by,(np.interp(0,s.az1[np.argsort(s.az1)],s.line[np.argsort(s.az1)])*s.hh-.016) if s.style not in('bald','receding') else .12);P,n=faceup(bx,by,.004);w=s.brow*(1-.55*np.abs(k)**2.2)*(1-.25*(k+1)/2);g.tube(A(P),np.stack([np.full(9,.0052*S),w*S],1),m(tuple(c_*.9 for c_ in s.hairc)),8,up=R@V(0,1,0))
        # nose
        nz,hk,ny=s.nose;p,n=faceup(0,-.026+ny,.0);k=np.linspace(0,1,6);y=lerp(.026,-.012,k);z=.002+.017*nz*np.sin(k**1.4*math.pi*.80)+hk*.003*np.exp(-((k-.4)/.2)**2);rr=np.interp(k,[0,.5,.8,1],[.0045,.0085*nz,.0125*nz,.0085*nz]);P=np.stack([np.zeros(6),p[1]+y,p[2]+z-.006],1);g.tube(A(P),rr*S,skp,16)
        if s.nath:t=np.linspace(0,2*math.pi,13);q=V(.013*nz,p[1]-.014,p[2]+.010*nz);g.tube(A(q+np.stack([np.sin(t)*.011+.006,np.cos(t)*.011-.009,np.zeros(13)],1)),.0014*S,m('#f2b632',spec=.8),5,cap=(0,0))
        # ears
        for sd in(-1,1):
            e=V(sd*(s.hw*s.wid(-.05)+.004),-.004,-.006);g.ball(A(e),np.array([.016,.031,.022])*S,skp,R@rz(-sd*.12)@ry(sd*.35));g.ball(A(e+V(sd*.010,.002,.004)),np.array([.008,.018,.011])*S,m(tuple(c_*.72 for c_ in s.skin),line=False),R@rz(-sd*.12)@ry(sd*.35),10,8)
            if s.jewel or(s.f and s.age>7):
                gold=m('#f2b632',spec=.9);q=e+V(sd*.004,-.034,.004);g.ball(A(q),.0062*S,gold,n=8,m=6)
                if s.jewel:g.lathe(A(q+V(0,-.026,0)),np.array([(.0002,.020),(.006,.016),(.012,.006),(.013,.0)])*S,gold,10,R)
        s.hair(g,A,R,S,x);s.facehair(g,A,R,S);s.headgear(g,A,R,S)
        if s.sindoor and s.style!='bald':
            t=np.linspace(.60,.88,5);P=s.onhead(np.stack([np.sin(s.part)*np.sqrt(1-t*t),t,np.cos(s.part)*np.sqrt(1-t*t)],1),.0145);g.tube(A(P),.0036*S,m('#d01c1c',line=False),6)
        if s.glasses:
            up=s.glassup and s.glasses is True;fr=m(s.b.get('frame','#1d1a20'),spec=.4);cy=s.ey+(.098 if up else 0);pr=[]
            for sd in(-1,1):
                t=np.linspace(0,2*math.pi,21);r_=(.050,.046) if not up else(.036,.030);P,n=faceup(sd*s.ex+np.cos(t)*r_[0],np.clip(cy+np.sin(t)*r_[1],-.14,.145),0);zc=P[...,2].mean()+(.024 if not up else .016);P[...,2]=lerp(P[...,2]+.02,zc,.6);g.tube(A(P),.0030*S,fr,6,cap=(0,0));pr.append(P)
                e=V(sd*(s.hw+.008),.012+(.05 if up else 0),-.01);i=0 if sd>0 else 10;g.tube(A([P[i],e]),.0028*S,fr,6)
            g.tube(A([pr[0][0],pr[1][10]]),.0030*S,fr,6)
        for k,sd in enumerate((-1,1)):
            if x.get('tears',0)>0:
                for j in range(3):
                    z=(x['t']*.55+j/3+k*.17)%1;p,n=faceup(sd*(s.ex+.004+.010*z),s.ey-er[1]-.002-z*.075,.004);g.ball(A(p),np.array([.0052,.0085,.004])*S*x['tears']*(.6+.6*math.sin(math.pi*z)),m('#eaf6ff',emis=.35,spec=.6),R,8,6)
            if x.get('sweat',0)>0:
                for j in range(2):
                    z=(x['t']*.16+j*.5+k*.3)%1;p,n=faceup(sd*(.088-.012*j),.075-z*.075-.028*j,.004);g.ball(A(p),np.array([.0052,.0095,.004])*S*x['sweat']*min(1,4*z,4*(1-z)),m('#f2f8ff',emis=.3,spec=.6),R,8,6)
    def hair(s,g,A,R,S,x):
        m=g.m;hc=s.hairc;lt=tuple(min(1,c*1.75+.035) for c in hc);hm=m(hc,lt,'hair',2.2,spec=.10,rim=.25);st=s.style
        if s.headw in('pagdi','topi','cap','pcap','dcap','helmet') and st not in('bald','receding'):th=np.minimum(s.HT,.008)
        else:th=s.HT
        g.grid(A(s.onhead(s.HD,th)),hm,uv=s.HU,wrap=True);sw=x.get('sway',0.);cov=bool(s.headw) or s.pallu
        if st=='bun':g.ball(A(V(0,-.005,-s.hd-.045)),np.array([.058,.055,.050])*S,hm,R,uvs=(6,1));g.tube(A([V(math.cos(t)*.047,-.005+math.sin(t)*.045,-s.hd-.020) for t in np.linspace(0,2*math.pi,15)]),.0075*S,m('#fff3df' if s.jewel else '#8a2f3b'),7,cap=(0,0))
        if st=='lowbun':g.ball(A(V(0,-.075,-s.hd-.024)),np.array([.052,.044,.042])*S,hm,R,uvs=(6,1))
        if st in('highbun','manbun') and not s.headw:
            c=V(.0,s.hh+.038,-.045);g.ball(A(c),np.array([.052,.045,.050])*S*(1 if st=='highbun' else .75),hm,R,uvs=(6,1))
            for i,(dx,dy,dz) in enumerate(((.05,.03,.0),(-.045,.04,.01),(.01,.05,-.03))):g.tube(A([c,c+V(dx,dy,dz),c+V(dx*1.7,dy*1.35,dz*1.5)]),np.array([.012,.008,.001])*S,hm,6)
        if st=='pony':
            b=V(0,.055,-s.hd-.012);P=[b,b+V(.0,.012,-.05),b+V(sw*.03,-.05,-.092),b+V(sw*.07,-.14,-.090),b+V(sw*.11,-.24,-.065)];g.tube(A(P),np.array([.020,.034,.042,.034,.004])*S,hm,12,uvs=(3,1));g.ball(A(b+V(0,.006,-.014)),np.array([.026,.026,.014])*S,m(s.c4),R,10,8)
        def braid(b,d,n=9,r=.026):
            for i in range(n):z=i/(n-1);p=b+d*z+V(sw*.10*z*z,0,-.02*math.sin(z*3));g.ball(A(p),np.array([r*(1.05-.45*z),.030,r*(1.-.4*z)])*S,hm,R@rz((-1)**i*.45),12,8,uvs=(4,1))
            g.ball(A(b+d*1.02+V(sw*.10,0,-.01)),.015*S,m('#d8342f'),R,8,6);g.tube(A([b+d*1.04+V(sw*.1,0,-.01),b+d*1.18+V(sw*.13,0,-.01)]),np.array([.012,.018])*S,hm,8)
        if st=='braid':braid(V(.055*(1 if s.seed>50 else -1),-.085,-s.hd+.005),V(.045*(1 if s.seed>50 else -1),-.33,-.035))
        if st=='twobraids':
            for sd in(-1,1):braid(V(sd*(s.hw-.012),-.055,-.030),V(sd*.045,-.19,.02),7,.021)
        if st in('open','bob','long'):
            ln={'open':.30,'bob':.075,'long':.20}[st]*(1+.12*math.sin(s.seed));a0_=62 if st!='long' else 92;a=np.radians(np.linspace(a0_,360-a0_,40));k=np.linspace(0,1,11)
            P=[]
            for z in k:
                y=lerp(.045,-.115-ln,z);yy=max(y/s.hh,-.55);w=np.sqrt(max(1-min(abs(yy),.55)**2,0));r0=np.array([s.hw*float(s.wid(yy))*w,s.hd*w]);fl=.022+.030*z+.007*np.sin(a*13+z*3)*(z>.1);edge=1-.55*np.exp(-((np.minimum(a-a[0],a[-1]-a))/.14)**2)*0
                P.append(np.stack([np.sin(a)*(r0[0]+fl)*edge,np.full(40,y)+.012*np.sin(a*5)*z,np.cos(a)*(r0[1]+fl)*(1-.10*z)+sw*.03*z*z],1))
            P=np.array(P);G=np.concatenate([P,P[::-1]*[.90,1,.90]]);g.grid(A(G),hm,uv=np.stack(np.broadcast_arrays(a[None]*2.2,np.linspace(0,1,22)[:,None]),-1),flip=True)
        if st=='spiky' and not cov:
            r=np.random.default_rng(int(s.seed*9))
            for i in range(13):
                az=r.uniform(-1.3,1.3);el=r.uniform(.62,.90);d=V(math.sin(az)*math.sqrt(1-el*el),el,math.cos(az)*math.sqrt(1-el*el));b=s.onhead(d[None],.012)[0];q=nrm(d+V(.35*np.sign(s.part),.55,.35));g.tube(A([b,b+q*.022,b+q*.046]),np.array([.020,.013,.001])*S,hm,7)
        if st in('side','undercut') and not cov:
            sd=-np.sign(s.part) or 1
            for i in range(4):
                az=s.part+sd*(.12+.22*i);el=.66-.03*i;d=V(math.sin(az)*math.sqrt(1-el*el),el,math.cos(az)*math.sqrt(1-el*el));b=s.onhead(d[None],.014)[0];g.tube(A([b+V(0,.030,-.02),b+V(sd*.012,.014,.012),b+V(sd*.030,-.010,.008)]),np.array([.019,.017,.002])*S,hm,8)
        if st=='curly' and not cov:
            r=np.random.default_rng(int(s.seed*9))
            for i in range(26):
                az=r.uniform(-3.1,3.1);el=r.uniform(.42 if abs(az)<1.2 else -.1,.97);d=V(math.sin(az)*math.sqrt(1-el*el),el,math.cos(az)*math.sqrt(1-el*el));g.ball(A(s.onhead(d[None],.026)[0]),r.uniform(.019,.028)*S,hm,R,8,6)
    def facehair(s,g,A,R,S):
        if s.f or s.fh in('none','stubble',None):return
        wh='white' in s.fh or s.age>66;hc=hexc('#dedbd6') if wh else s.hairc;m=g.m;hm=m(hc,tuple(min(1,c*1.5+.03) for c in hc),'hair',3.,rim=.2)
        if s.fh.startswith('mus') or s.fh in('beard_white','beard_long'):
            tk={'mus_thick':1.35,'mus_thin':.72}.get(s.fh,1.)
            for sd in(-1,1):
                k=np.linspace(0,1,7);bx=sd*k*.052;by=-.052+.006*np.sin(k*math.pi)-.016*k**2+(.014*k**4 if s.seed>45 else 0);P,n=s.surf(bx,by,.006);g.tube(A(P),np.stack([np.interp(k,[0,.3,1],[.008,.010,.0015])*S,np.interp(k,[0,.35,1],[.0085,.0125,.002])*tk*S],1),hm,10,up=R@V(0,1,0))
        if s.fh in('beard_short','mus_beard','beard_white','beard_long'):
            ln,dn_={'beard_short':(.010,.004),'mus_beard':(.015,.006),'beard_white':(.026,.045),'beard_long':(.030,.150)}[s.fh];az=np.radians(np.linspace(-96,96,61));a=np.abs(np.degrees(az));up=np.interp(a,[0,14,24,40,60,78,90,96],[-.70,-.68,-.52,-.36,-.22,-.02,.10,.12]);k=np.concatenate([np.linspace(1,.06,20),[.03,0,0]])[:,None];el=np.sin(lerp(np.arcsin(up),-math.pi/2+.02,k));z=np.minimum(1,(1-(a/96)**8))[None];th=ln*np.concatenate([np.ones(20),[.8,.4,-.5]])[:,None]*np.where(a>95,-.5,z);D=np.stack([np.sin(az)*np.sqrt(np.maximum(0,1-el*el)),el,np.cos(az)*np.sqrt(np.maximum(0,1-el*el))],-1);P=s.onhead(D,th);dn=sm(-.70 if dn_>.03 else -.45,-1.,el);P[...,1]-=dn*dn_;P[...,2]+=dn*.03*(dn_>.03);P[...,0]*=1-dn*.10;g.grid(A(P),hm,uv=np.stack(np.broadcast_arrays(az*2.2,el),-1),flip=True)
    def headgear(s,g,A,R,S):
        m=g.m;az=s.az1;a=np.abs(np.degrees(az));k=s.headw;KK=np.concatenate([[0,0,.03],np.linspace(.07,1,26)])[:,None];LP=np.array([-.5,.45,.85]+[1]*26)[:,None]
        def shell(line,th,mat):
            l0=np.arcsin(np.clip(line,-.999,.999));el=np.sin(l0+(math.pi/2-l0)*KK);az_=np.broadcast_to(az,el.shape);D=np.stack([np.sin(az_)*np.sqrt(np.maximum(0,1-el*el)),el,np.cos(az_)*np.sqrt(np.maximum(0,1-el*el))],-1);t_=th(el,az_) if callable(th) else np.full_like(el,th);g.grid(A(s.onhead(D,t_*LP)),mat,uv=np.stack([az_*.16*2,el*.16],-1),wrap=True)
        if k=='pagdi':
            c=m(s.c4,tuple(x*.72 for x in s.c4));shell(np.interp(a,[0,60,90,180],[.44,.30,.10,-.20]),lambda el,z:.040+.016*np.abs(np.sin((el*7+np.abs(z)*.55)*1.5))+.020*sm(.4,.9,el),c);g.tube(A([V(0,.10,-s.hd-.04),V(.03,-.02,-s.hd-.06),V(.045,-.17,-s.hd-.045)]),np.array([[.03,.02],[.035,.010],[.045,.006]])*S,c,10)
        elif k=='topi':g.lathe(A(V(0,.066,-.012)),np.array([(s.hw*.965,0),(s.hw*.99,.012),(s.hw*.90,.070),(s.hw*.55,.088),(.001,.090)])*S,m(s.b.get('capc','#f6f4ee')),24,R@rx(-.08))
        elif k in('cap','pcap','dcap'):
            col={'cap':'#1f2a4d','pcap':'#c2a06a','dcap':s.b.get('capc','#e8342b')}[k];c=m(col);b=V(0,.062,-.004);Q=R@rx(-.05)
            if k=='dcap':g.lathe(A(b),np.array([(s.hw*1.04,-.004),(s.hw*1.06,.02),(s.hw*.98,.062),(s.hw*.62,.096),(.001,.106)])*S,c,24,Q);g.ball(A(b+V(0,.108,0)),.007*S,c,R,8,6)
            else:
                g.lathe(A(b),np.array([(s.hw*1.03,-.006),(s.hw*1.035,.034)])*S,m('#8c1c1c' if k=='pcap' else '#11162b'),24,Q);g.lathe(A(b),np.array([(s.hw*1.035,.034),(s.hw*1.30,.066),(s.hw*1.28,.080),(s.hw*.7,.092),(.001,.094)])*S,c,24,Q);p=A(b+V(0,.030,s.hd*1.05));g.lathe(p,np.array([(.0165,-.004),(.0165,.002),(.0001,.004)])*S,m('#f2c64a',spec=.9),10,R@rx(1.45))
            t=np.linspace(-1.15,1.15,15);P=np.array([[V(math.sin(q)*s.hw*(1.03+.0*z),.062-.022*z,math.cos(q)*(s.hd*1.02)+z*(.062 if k!='dcap' else .080)*math.cos(q*1.05)) for q in t] for z in(0,.5,1)]);P2=np.concatenate([P,P[::-1]-[0,.006,0]]);g.grid(A(P2),m('#11131c' if k!='dcap' else col,spec=.3),flip=True)
        elif k=='helmet':
            c=m(s.b.get('capc',s.c1),spec=.5,rim=.3);shell(np.interp(a,[0,50,62,75,180],[.50,.44,.0,-.62,-.72]),.046,c);q=np.linspace(.62,2.7,15);g.grid(A(np.array([[s.onhead(nrm(V(x_,math.sin(z),math.cos(z)))[None],.049)[0] for x_ in np.linspace(-.17,.17,5)] for z in q])),m('#f5f0e2',line=False))
        if s.pallu and not k:
            c=m(s.c1,s.c2,s.pt or 'dots',9);ln=np.interp(a,[0,30,62,80,180],[.70,.62,.12,-.55,-1.2]);shell(ln,.030,c);b=m(s.c4)
            t=np.linspace(-1,1,25);az_=t*1.42;el_=np.interp(np.abs(np.degrees(az_)),[0,30,62,80,90],[.72,.64,.14,-.50,-.8]);Q=np.stack([np.sin(az_)*np.sqrt(np.maximum(0,1-el_**2)),el_,np.cos(az_)*np.sqrt(np.maximum(0,1-el_**2))],1);g.tube(A(s.onhead(Q,.030)),.0065*S,b,7)
    def hand(s,g,sd,w,R,sh,S):
        """sd +1 left -1 right; w wrist; R columns: x thumb side, y back of hand, z fingers"""
        m=g.m;sk=m(s.skin,spec=.05);A=lambda P:(np.asarray(P)*[-sd*S,S,S])@R.T+w;k=np.linspace(0,1,5);g.tube(A(np.stack([np.zeros(5),np.zeros(5),k*.074-.006],1)),np.stack([np.interp(k,[0,.3,1],[.021,.031,.034]),np.interp(k,[0,.4,1],[.018,.017,.0145])],1)*S,sk,12,up=R[:,1]);th,*cr,sp=sh
        for i,(x,l,rr) in enumerate(((.0265,.060,.0098),(.009,.067,.0101),(-.009,.062,.0098),(-.0255,.049,.0088))):
            c=cr[i];a=np.cumsum([0,c*1.35,c*1.45,c*.9])[1:];b=V(x,.001,.068-.004*abs(i-1.2));P=[b-V(0,0,.012),b];yaw=sp*(1.4-i)*.17*(1-c)
            for q,f in zip(a,(.44,.31,.25)):d=V(math.sin(yaw)*math.cos(q),-math.sin(q),math.cos(yaw)*math.cos(q));P.append(P[-1]+d*l*f)
            g.tube(A(P),np.array([.9,1,.97,.92,.72])*rr*S,sk,8)
        a=th;b=V(.022,-.004,.012);d1=nrm(lerp(V(.95,-.10,.55),V(.45,-.75,.60),a));d2=nrm(lerp(V(.55,-.05,.85),V(-.55,-.70,.55),a));g.tube(A([b,b+d1*.030,b+d1*.030+d2*.024,b+d1*.030+d2*.043]),np.array([.013,.0125,.0110,.0082])*S,sk,8)
    def draw(s,g,P,x):
        """P = solved skeleton from solve(); builds the whole body in world space"""
        m=g.m;S=s.S;s.hs=s.S*(1. if not s.kid else 1.0/s.S*.98);J=P;top,low=s.top,s.low;f=s.fat;fem=1 if s.f else 0;old=s.age>60
        pel,che,Rp,Rc=J['pel'],J['che'],J['Rp'],J['Rc'];up=J['neck']-pel
        # torso rings: t, half width, half depth
        sw=.150+(.012 if not s.f else -.008)+.02*f;W=dict(hoodie=1.12,sweater=1.10,jacket=1.12,delivery=1.10,guard=1.06,police=1.05,coat=1.08,school=1.03,baniyan=.98).get(top,1.03)
        ts=np.array([-.06,.02,.18,.36,.55,.72,.86,.95,1.0]);hw=np.array([.154,.153,.136,.122+.03*f,.130,.148,.146,.110,.058])*(1+.35*f)*W;hd=np.array([.095,.104,.100+.05*f,.098+.055*f,.100+.02*f+.014*fem,.100+.016*fem,.086,.066,.050])*(1+.35*f)*W
        if s.kid:hw*=.92;hd*=.95
        hw[5:7]=np.maximum(hw[5:7],sw*.93);ctr=lambda t:pel+up*t+Rc[:,2]*(-.010*math.sin(max(0,min(1,t))*3.1))*S;Rt=lambda t:_nlerp(Rp,Rc,float(sm(0,.7,t)))
        def ring(t,a,o=0.):   # point on the torso skin, angle a from front
            w=np.interp(t,ts,hw)+o;d=np.interp(t,ts,hd)+o;c=np.asarray(ctr(t));Q=Rt(t);bel=.028*f*math.exp(-((t-.30)/.22)**2);return c+Q[:,0]*(np.sin(a)*w*S)[...,None]+Q[:,2]*((np.cos(a)*d+np.maximum(np.cos(a),0)*bel)*S)[...,None] if np.ndim(a) else c+Q[:,0]*math.sin(a)*w*S+Q[:,2]*(math.cos(a)*d+max(math.cos(a),0)*bel)*S
        an=np.linspace(0,2*math.pi,28,endpoint=False)+math.pi;tt=np.array([-.08,-.03,.04,.12,.22,.33,.44,.55,.65,.74,.82,.89,.95,1.0])
        body=lambda mat,o=0.,t0=-.08,t1=1.,us=6.:g.grid(np.array([ring(t,an,o) for t in tt if t0<=t<=t1]),mat,uv=np.stack(np.broadcast_arrays((an-math.pi)[None]/(2*math.pi)*us*.16*6,np.array([t for t in tt if t0<=t<=t1])[:,None]*.5),-1),wrap=True)
        band=lambda t,mat,r=.010,o=.004:g.tube(np.array([ring(t,q,o) for q in np.linspace(0,2*math.pi,29)]),np.array([r*1.0,r*.7])[None].repeat(29,0)*S,mat,8,cap=(0,0),up=Rt(t)[:,1])
        strip=lambda pts,w,mat,o=.010:_strip(g,pts,w,mat)
        c1,c2,c3,c4=s.c1,s.c2,s.c3,s.c4;pm=lambda c=c1,d=c2,pt=s.pt,sc=None:m(c,d,pt,sc or {'dots':14,'flower':9,'leheriya':7,'bands':9,'checks':12,'stripes':16}.get(pt,8));plain=lambda c,**k:m(c,**k);dk=lambda c,k=.72:tuple(x_*k for x_ in c)
        skin=m(s.skin,spec=.05);cloth=pm();sl=cloth;long_sl=True;cuff=None;hem=0;hemm=None
        blouse=top in('saree','lehenga')
        T=dict(hoodie=(plain(c1),1),sweater=(m(c1,c2,s.pt if s.pt in('bands','checks') else None,9),1),jacket=(plain(c1),1),tee=(pm(pt=s.pt if s.pt in('bands',) else None,sc=6),0),shirt=(pm(c2 if sum(c2)>1.8 else c1,c1 if sum(c2)>1.8 else c2,s.pt if s.pt in('checks','stripes') else None),1),halfshirt=(pm(c1,c2,s.pt if s.pt in('checks','stripes') else None),0),kurta=(plain(c2 if s.role in('dada','baba') else c1),1),kurta_short=(plain(c1),1),saree=(plain(dk(c4,.9)),0),lehenga=(plain(c4),0),suit=(pm(),1),kurti=(pm(),1),nighty=(pm(c1,c2,'flower',8),0),frock=(pm(c1,c2,s.pt or 'dots',10),0),baniyan=(plain('#f1efe8'),-1),guard=(plain('#8fa6c4'),1),police=(plain('#c2a06a'),0),delivery=(plain(s.b.get('uniform','#e8342b')),0),school=(plain('#f4f4f0'),0),school_f=(plain('#f4f4f0'),0),coat=(plain('#f3f5f6'),1))[top]
        cloth,ls=T;body(cloth,us=6.)
        # neck
        nk=J['neck'];hc=J['head'];Rh=J['Rh'];nb=nk-nrm(up)*.03*S;g.tube([nb,lerp(nb,hc,.5),hc-Rh[:,1]*(s.hh*s.hs*.72)],np.array([.049,.043,.044])*(1+.25*f)*(1 if not s.f else .90)*S,skin,14,cap=(0,0))
        # arms
        W_={}
        for sd,k in((1,'l'),(-1,'r')):
            sh,el,wr,Rw=J['sh'+k],J['el'+k],J['wr'+k],J['Rw'+k];pf=dict(hoodie=1.18,sweater=1.12,jacket=1.2,kurta=1.08,coat=1.12).get(top,1.0)*(1+.30*f)*(1 if not s.f else .90)*(1 if not s.kid else .85)
            z=np.linspace(0,1,13);C_=_bend(sh+Rc[:,0]*sd*-.028*S,sh,el,wr,z);ar=lambda q,a:np.interp(q,[0,.12,.3,.5,.62,.85,1],a)*pf*S
            if ls==1:
                g.tube(C_[:],ar(z,[.050,.060,.054,.047,.045,.040,.034]),cloth,14,cap=(1,0),uvs=(.9,1));e=wr+nrm(el-wr)*.004*S;d=nrm(wr-el);cf=plain(dk(c1)) if top in('hoodie','sweater','jacket') else cloth;g.tube([wr-d*.030*S,wr-d*.002*S],np.array([.0425,.0405])*pf*S,cf,14,cap=(1,1),round_=False)
            else:
                g.tube(C_,ar(z,[.044,.046,.040,.035,.034,.029,.023])*(1 if not s.f else .95)*np.where((z<.2)&(ls>=0),.45,1),skin,12,cap=(1,0));q=np.linspace(0,.50 if ls==0 else .10,7)
                if ls==0:
                    if blouse or top=='frock':q=np.linspace(0,.36,6)
                    g.tube(_bend(sh+Rc[:,0]*sd*-.028*S,sh,el,wr,q),np.interp(q,[0,.15,.5],[.052,.062,.060])*pf*S,cloth,14,cap=(1,1),uvs=(.9,1),round_=False)
            s.hand(g,sd,wr,Rw,x['hand'+k],S*(1.13 if not s.kid else 1.0))
            d=nrm(wr-el)
            if s.jewel and s.f:
                for i,c in enumerate(('#d8242b','#f2b632','#d8242b','#f2b632')):p=wr-d*(.022+.0125*i+(.0 if ls!=1 else .002))*S;Q=frame(d);t=np.linspace(0,2*math.pi,17);r_=(.0335 if ls!=1 else .042);g.tube(p+(np.cos(t)[:,None]*Q[:,0]+np.sin(t)[:,None]*Q[:,1])*r_*S,.0050*S,m(c,spec=.7),6,cap=(0,0))
            elif k=='l' and s.age>15 and s.seed>35:p=wr-d*.022*S;g.tube([p-d*.010*S,p+d*.010*S],(.029 if ls!=1 else .041)*S,plain('#1c1c22'),12,round_=False);g.ball(p+Rw[:,1]*(.029 if ls!=1 else .040)*S,np.array([.017,.007,.017])*S,plain('#dfe6ec',spec=.6),Rw,10,6)
        # legs and lower clothes
        lowc={'jeans':'#2f4f80','trousers':s.b.get('trousers') or ('#d8c7a2' if s.seed>50 else '#4a4a52'),'joggers':'#3a3d46','shorts':'#6b5b3a' if s.seed>50 else '#33506e','uniform':'#25304d','khaki':'#b08d57','pajama':'#f0ede4','dhoti':'#f4f0e6','lungi':'#3f6b8a','salwar':None}.get(low,'#2f4f80')
        if s.f and top in('suit','nighty'):lowm=plain(c4 if top=='suit' else c1)
        elif top=='school':lowm=plain('#2b3a5e')
        elif top in('school_f','frock'):lowm=None
        else:lowm=plain(hexc(lowc) if isinstance(lowc,str) else lowc)
        lr=np.array([.074,.078,.062,.060,.050])*(1+.30*f) if low not in('pajama','salwar') and top!='suit' else np.array([.076,.084,.078,.076,.052])*(1+.3*f)
        if s.f:lr[:2]*=1.04
        if s.kid:lr=lr*.86
        L_={}
        for sd,k in((1,'l'),(-1,'r')):
            hp,kn,ak,Rf=J['hp'+k],J['kn'+k],J['ak'+k],J['Rf'+k];z=np.linspace(0,1,11);C_=_bend(hp+Rp[:,1]*.02*S,hp,kn,ak,z);L_[k]=C_
            if blouse or top=='nighty':pass
            elif lowm is None or low=='shorts' and top!='suit':
                g.tube(C_,np.interp(z,[0,.3,.5,.65,1],[.062,.056,.044,.044,.028])*(1+.25*f)*(.92 if s.kid else 1)*S,skin,12)
                if lowm is not None:q=np.linspace(0,.44,6);g.tube(_bend(hp+Rp[:,1]*.02*S,hp,kn,ak,q),np.array([.084,.086,.084,.080,.078,.080])*(1+.3*f)*(.9 if s.kid else 1)*S,lowm,14,round_=False)
            else:g.tube(C_,np.interp(z,[0,.25,.5,.7,1],lr)*S,lowm,14,cap=(1,1),uvs=(1,1))
            s.foot(g,ak,Rf,S*(1 if not s.kid else .86),low,top)
        # skirts of kurta / saree / frock follow the legs
        def skirt(t1,r0,r1,mat,pl=0.,o=0.,back=0.,border=None,n=30):
            a=np.linspace(0,2*math.pi,n,endpoint=False)+math.pi;k=np.linspace(0,t1,12);G=[ring(.10,a,.006+o),ring(.02,a,.014+o),ring(-.05,a,.024+o)]
            for q in k[2:]:
                l=_bend(J['hpl']+Rp[:,1]*.02*S,J['hpl'],J['knl'],J['akl'],np.array([q]))[0];r=_bend(J['hpr']+Rp[:,1]*.02*S,J['hpr'],J['knr'],J['akr'],np.array([q]))[0];c=(l+r)/2;sep=np.linalg.norm((l-r)*[1,.6,1])/2;d1=_bend(J['hpl'],J['hpl'],J['knl'],J['akl'],np.array([min(q+.03,1)]))[0]+_bend(J['hpr'],J['hpr'],J['knr'],J['akr'],np.array([min(q+.03,1)]))[0]-l-r;ax=nrm(-d1) if np.linalg.norm(d1)>1e-5 else V(0,1,0);wx=nrm(l-r) if sep>.02 else Rp[:,0];wx=nrm(wx*.5+Rp[:,0]*.5);fz=nrm(np.cross(wx,ax));wx=np.cross(ax,fz);rad=max(lerp(r0,r1,q/t1),.150*(1+.3*f)*(1-q*1.5)*(.9 if s.kid else 1))*S;pw=1+pl*np.cos(a*9)*(q/t1);dp=max(rad*.80,abs((l-r)@fz)/2+.082*S)
                G.append(c+wx*(np.sin(a)*pw*(rad*.55+sep+.028*S+o*S))[:,None]+fz*(np.cos(a)*pw*(dp+o*S))[:,None])
            G=np.array(G);n_=len(G);uv=np.stack(np.broadcast_arrays((a-math.pi)[None]/(2*math.pi)*.95,np.linspace(0,1,n_)[:,None]*t1*.95),-1);g.grid(G,mat,uv=uv,wrap=True,flip=True)
            if border is not None:q=np.concatenate([G[-1],G[-1][:1]]);g.tube(q,np.array([.016,.006])[None].repeat(len(q),0)*S,border,6,cap=(0,0),up=(0,1,0))
            return G
        gold=m('#f0b42c',spec=.5)
        if top in('kurta','suit','kurti','kurta_short'):skirt({'kurta':.52,'suit':.55,'kurti':.42,'kurta_short':.22}[top]*(1),.125*(1+.3*f),.165*(1+.25*f),cloth,.03,border=plain(c2 if top in('suit','kurti') else dk(c1 if s.role not in('dada','baba') else c2,.86)))
        if top=='nighty':skirt(.93,.135*(1+.3*f),.17,cloth,.04,border=plain(c4))
        if top in('frock','school_f'):skirt(.46,.125,.24,pm(c1,c2,s.pt or 'dots',10) if top=='frock' else plain('#2b3a5e'),.10)
        if top=='coat':skirt(.40,.135,.15,cloth,.02)
        if low=='dhoti' and top!='saree':skirt(.86,.13,.12,lowm,.06)
        if low=='lungi':skirt(.90,.125,.125,m(hexc(lowc),'#e8e0c8','checks',9),.02)
        if blouse:
            bd=gold if s.age<60 else plain(c4);G=skirt(.975,.13*(1+.3*f),.155 if top=='saree' else .30,pm(c1,c2,s.pt or s.pt2) if top=='saree' else pm(c1,c2,'flower',7),.07 if top=='saree' else .05,border=bd)
            mid=np.linspace(.10,.34,4);g.grid(np.array([ring(t,an,.001) for t in mid]),skin,wrap=True) if not old else None
        # sash across the chest: pallu, dupatta
        if blouse or top=='suit' or s.extra=='dupatta':
            sc=pm(c1,c2,s.pt or s.pt2) if blouse else m(s.c2,s.c4 if s.pt2!='blotch' else dk(s.c1,.55),s.pt2,9);n=15;q=np.linspace(0,1,n);tq=np.interp(q,[0,.35,.62,.80,.92,1],[.02,.42,.78,.97,.80,.40]);aq=np.interp(q,[0,.35,.62,.80,.92,1],[-1.35,-.45,.42,1.05,2.2,2.55]);wd=.070 if blouse else .058;rows=[]
            for i in range(n):
                p=ring(tq[i],aq[i],.017+.010*math.sin(q[i]*3.1));j=max(0,min(n-2,i));d=ring(tq[j+1],aq[j+1],.017)-ring(tq[j],aq[j],.017);nn=nrm(p-ctr(tq[i]));b=nrm(np.cross(nn,d));z=np.linspace(-1,1,9);rows.append(p+b*(z*wd*(1+.25*(q[i]<.3)))[:,None]*S-nn*((z*z)*.016+.003*np.cos(z*9))[:,None]*S)
            rows=np.array(rows)
            if blouse:   # hanging end behind the shoulder
                p=rows[-1];
                for i in range(1,6):rows=np.concatenate([rows,(p+V(0,-.095*i,0)*S-Rc[:,2]*(.018*i)*S)[None]])
            M_=len(rows);uv=np.stack(np.broadcast_arrays(np.linspace(-1,1,9)[None]*wd,np.linspace(0,1,M_)[:,None]*.95),-1);g.grid(rows,sc,uv=uv)
            for e in(0,-1):g.tube(rows[:,e],np.array([.0075,.005])[None].repeat(M_,0)*S,gold if blouse else plain(s.c4),6)
        # collars and details
        def nring(t,r,mat,o):q=np.linspace(0,2*math.pi,21);g.tube(np.array([ring(t,z,o) for z in q]),r*S,mat,9,cap=(0,0))
        front=lambda t,o=.004,a=0.:ring(t,a,o)
        if top=='hoodie':
            h=plain(dk(c1,.86));q=np.linspace(0,2*math.pi,25);g.tube(np.array([ring(.955,z,.012+.018*(1-math.cos(z))/2)-Rc[:,1]*.012*S*math.cos(z)-Rc[:,2]*.035*S*(1-math.cos(z))/2 for z in q]),np.array([.022+.018*(1-math.cos(z))/2 for z in q])*S,plain(c1),10,cap=(0,0));band(-.05,h,.022,.0)
            for sd in(-1,1):p=front(.86,.012,sd*.24);g.tube([p,p-Rc[:,1]*.05*S+Rc[:,2]*.004*S,p-Rc[:,1]*.095*S+Rc[:,2]*.003*S],.0042*S,plain('#f3efe4'),6)
            p=[front(t,.010,a) for t,a in((.34,-.50),(.34,.50),(.12,.80),(.12,-.80))];_strip(g,np.array([[ring(t,a,.012) for a in np.linspace(-w_,w_,7)] for t,w_ in((.36,.42),(.26,.62),(.14,.80))]),0,h)
        elif top in('sweater',):nring(.93,.017,plain(dk(c1,.8)),.004);band(-.05,plain(dk(c1,.8)),.022,.0);g.tube(np.array([ring(.965,z,.004) for z in np.linspace(0,2*math.pi,17)]),.012*S,plain(c2),7,cap=(0,0))
        elif top in('shirt','halfshirt','police','guard','coat','school','school_f','delivery'):
            cc=cloth if top!='delivery' else plain('#22242c')
            for sd in(-1,1):_strip(g,np.array([[ring(.985,sd*z,.016) for z in(.10,.45,.9,1.5,2.2,2.9)],[ring(t,sd*z,.026) for z,t in((.16,.905),(.45,.915),(.9,.935),(1.5,.955),(2.2,.955),(2.9,.955))],[ring(t,sd*z,.028) for z,t in((.40,.85),(.62,.872),(1.,.905),(1.5,.935),(2.2,.94),(2.9,.94))]]),0,cc,sd<0)
            ln=np.array([front(t,.0035) for t in np.linspace(.88,.0,9)]);g.tube(ln,.0026*S,m(dk(hexc('#6a6a70')) if sum(c1)>1.5 else '#1a1a1e',line=False),5)
            for t in(.78,.60,.42,.24):g.ball(front(t,.006,.05),.0062*S,plain('#f5f2ea'),n=8,m=5)
            if top in('police','guard'):
                band(.02,plain('#5a2f16'),.018,.006);g.box(front(.02,.022),np.array([.034,.028,.008])*S,gold,Rt(.02));_strip(g,np.array([[ring(t,a,.008) for a in(-.60,-.36)] for t in(.70,.56)]),0,plain(dk(hexc('#c2a06a' if top=='police' else '#8fa6c4'),.85)));p=ring(.68,.45,.010);g.box(p,np.array([.060,.016,.004])*S,plain('#15151b'),Rt(.68)@ry(.42))
                for sd in(-1,1):q=J['sh'+('l' if sd>0 else 'r')];g.box(q+Rc[:,1]*.052*S-Rc[:,0]*sd*.028*S,np.array([.085,.010,.036])*S,plain('#5a2f16' if top=='police' else '#25304d'),Rc@rz(-sd*.30))
            if top in('school','school_f'):g.tube(np.array([front(t,.012) for t in(.88,.8,.6,.40,.34)]),np.array([[.014,.006],[.010,.005],[.016,.005],[.021,.005],[.002,.003]])*S,m('#b3261e','#f2c64a','diagonal',30),8,up=Rc[:,2])
            if top=='delivery':_strip(g,np.array([[ring(t,a,.004) for a in np.linspace(.20,.62,5)] for t in(.74,.64)]),0,plain('#ffffff'))
        elif top=='jacket':
            nring(.95,.024,plain(dk(c1,.8)),.006);band(-.05,plain(dk(c1,.75)),.022,.0);_strip(g,np.array([[ring(t,a,.005) for a in np.linspace(-w_,w_,5)] for t,w_ in((.94,.40),(.6,.30),(.2,.26),(-.02,.24))]),0,plain(c2));g.tube(np.array([ring(t,-w_,.007) for t,w_ in((.94,.42),(.6,.32),(.2,.28),(-.04,.26))]),.0045*S,plain('#c9ccd2',spec=.6),6);g.tube(np.array([ring(t,w_,.007) for t,w_ in((.94,.42),(.6,.32),(.2,.28),(-.04,.26))]),.0045*S,plain('#c9ccd2',spec=.6),6)
        elif top=='tee':nring(.95,.008,plain(dk(c1,.75)),.004);_strip(g,np.array([[ring(t,a,.004) for a in np.linspace(-.5,.5,7)] for t in(.70,.60,.50)]),0,m(c2,c4,'diagonal',9,line=False)) if s.pt!='bands' else None
        elif top in('kurta','kurta_short','suit','kurti','nighty'):
            nring(.94,.008,plain(c2 if top!='kurta' else dk(c2,.8)),.004);_strip(g,np.array([[ring(t,a,.005) for a in np.linspace(-.13,.13,3)] for t in(.94,.80,.62,.50)]),0,plain(c2 if s.f else dk(c1 if s.role not in('dada','baba') else c2,.86)))
            for t in(.84,.72,.60):g.ball(front(t,.009),.0056*S,gold,n=8,m=5)
        elif top=='baniyan':nring(.90,.004,plain('#cfccc2'),.003)
        if s.extra=='vest':
            vc=plain(c3)
            for sd in(-1,1):_strip(g,np.array([[ring(t,sd*a,.014) for a in np.linspace(a0,2.0,9)] for t,a0 in((.90,.62),(.72,.36),(.5,.18),(.25,.12),(.02,.14))]),0,vc,sd<0)
            _strip(g,np.array([[ring(t,a,.014) for a in np.linspace(1.9,2*math.pi-1.9,9)] for t in(.93,.7,.4,.02)]),0,vc)
        if s.extra=='gamcha':
            q=np.linspace(-2.2,2.2,17)
            g.tube(np.array([ring(.96-.02*math.cos(z),z+math.pi,.016) for z in q]),np.array([.022,.018])[None].repeat(17,0)*S,m('#d8342f','#f6efe0','checks',22),8)
            for sd in(-1,1):p=ring(.93,sd*.75,.020);g.tube([p,p-V(0,.12,0)*S+Rc[:,2]*.02*S,p-V(0,.25,0)*S+Rc[:,2]*.012*S],np.array([[.022,.012],[.032,.009],[.036,.007]])*S,m('#d8342f','#f6efe0','checks',22),8,up=Rc[:,2])
        if s.extra=='shawl':
            a=np.linspace(.42,2*math.pi-.42,27);k=np.linspace(0,1,9);G=[]
            for z in k:t=lerp(1.0,.12,z);o=.030+.07*z;G.append(ring(t,a,0)*0+np.array([ring(t,q,o+.012*math.sin(q*9)*z) for q in a]))
            G=np.array(G);g.grid(np.concatenate([G,lerp(G[::-1],np.array([ctr(.5)]),.06)]),m(c3,c4,'stripes' if s.seed>50 else None,3),flip=False)
        if s.extra=='bigbag':
            c=ctr(.50)-Rc[:,2]*(hd[4]+.155)*S;g.box(c,np.array([.36,.40,.28])*S,plain(s.b.get('uniform','#e8342b')),Rc,b=.02*S)
            g.box(c-Rc[:,2]*.142*S,np.array([.24,.12,.004])*S,plain('#fff6ea'),Rc)
            for sd in(-1,1):g.tube(np.array([ring(t,sd*a,.014) for t,a in((.98,1.6),(.90,.62),(.65,.58),(.40,.9),(.36,1.5))]),np.array([.016,.006])[None].repeat(5,0)*S,plain('#1d1f27'),8,up=Rc[:,0])
        if s.jewel and s.f and s.age>18:
            q=np.linspace(-1.25,1.25,15);g.tube(np.array([ring(.93-.24*math.cos(z*1.25)*max(0,1-abs(z)/1.5),z*.55,.024) for z in q]),.0042*S,m('#16110f'),6);g.ball(ring(.70,0,.026),np.array([.012,.012,.006])*S,gold,Rc,10,6)
        s.head(g,Rh,hc,x)
    def foot(s,g,ak,R,S,low,top):
        m=g.m;fem=s.f;san=(top in('saree','suit','lehenga','nighty') or low in('pajama','dhoti','lungi') or s.b.get('chappal'));A=lambda P:(np.asarray(P)*S)@R.T+ak
        if san:
            g.tube(A([(0,-.035,-.040),(0,-.040,.02),(0,-.050,.085),(0,-.056,.135)]),np.array([[.028,.026],[.031,.026],[.038,.018],[.028,.010]])*S,m(s.skin),12);sole=m('#7a4a28' if not fem else '#8c2f3b');g.box(A([(0,-.070,.045)])[0],np.array([.082,.014,.235])*S,sole,R,b=.005*S)
            for sd in(-1,1):g.tube(A([(0,-.040,.112),(sd*.022,-.024,.075),(sd*.040,-.062,.040)]),np.array([.007,.009,.009])*S,m('#d8342f' if fem else '#2a2320'),7)
        else:
            c=s.shoe if top not in('police','guard','school') else hexc('#17171c');g.tube(A([(0,-.030,-.045),(0,-.028,.0),(0,-.040,.060),(0,-.050,.130)]),np.array([[.036,.040],[.040,.044],[.044,.034],[.038,.024]])*S,m(c,spec=.15),12);g.box(A([(0,-.069,.040)])[0],np.array([.088,.018,.250])*S,m('#f4f1ea' if top not in('police','guard','school') else '#0f0f12'),R,b=.006*S)
def _nlerp(A,B,t):
    M=A*(1-t)+B*t;u,_,v=np.linalg.svd(M);return u@v
def _bend(a0,a,b,c,z):
    """points along a two-bone limb with a rounded joint; z 0..1"""
    l1,l2=np.linalg.norm(b-a),np.linalg.norm(c-b);k=l1/(l1+l2);d=.10;z=np.asarray(z,'f8')[:,None];P=np.where(z<k,lerp(a,b,np.clip(z/k,0,1)),lerp(b,c,np.clip((z-k)/(1-k),0,1)));w=np.clip(1-np.abs(z-k)/d,0,1);P1=lerp(a,b,(k-d)/k);P2=lerp(b,c,d/(1-k));u=np.clip((z-k+d)/(2*d),0,1);Q=(1-u)**2*P1+2*u*(1-u)*b+u*u*P2;P=np.where(np.abs(z-k)<d,Q,P);P=np.where(z<=0,a0*.5+P*.5,P);return P
def _strip(g,P,w,mat,flip=False):
    P=np.asarray(P);g.grid(P,mat,uv=np.stack(np.meshgrid(np.linspace(0,.2,P.shape[1]),np.linspace(0,.3,P.shape[0])),-1),flip=flip)

# ------------------------------------------------------------------ poses
REST=dict(l=(.215,.80,.05),r=(-.215,.80,.05),sl='relax',sr='relax',lean=0.,side=0.,twist=0.,dy=0.,dz=0.,dx=0.,hy=0.,hp=0.,hr=0.,fl=(.085,0,.0),fr=(-.085,0,.0),pl=0.,pr=0.,yl=.12,yr=-.12,pelp=0.)
def _w(t,f,a=1.,p=0.):return a*math.sin(t*f*2*math.pi+p)
def act(name,t,ph,k,o):
    """pose for an action at time t (seconds in the shot); ph = person phase, k = 0..1 through the shot, o = options"""
    q=dict(REST);u=t+ph;br=_w(u,.27);e=float(o.get('energy',1.));ez=float(sm(0,1,min(1,t/max(.05,o.get('ease',.35)))))
    q.update(dy=.003*br,hp=.012*_w(u,.23),hy=.03*_w(u,.11),hr=.02*_w(u,.17,p=1),side=.008*_w(u,.13));up=(0,1,0)
    def L(p,s='relax',fd=None,bk=None,ep=None):q.update(l=p,sl=s,fdl=fd,bkl=bk,epl=ep)
    def R(p,s='relax',fd=None,bk=None,ep=None):q.update(r=p,sr=s,fdr=fd,bkr=bk,epr=ep)
    mx=lambda v:None if v is None else (-v[0],v[1],v[2])
    def B(p,s='relax',fd=None,bk=None,ep=None):L(p,s,fd,bk,ep);R(mx(p),s,mx(fd),mx(bk),mx(ep))
    if name in('stand','idle'):pass
    elif name=='talk':w=_w(u,.55,.03);R((-.17,1.06+w,.27),'open',(.15,.45,.85),(-.35,-.75,.35));L((.21,.86,.10));q.update(hy=q['hy']+.05*_w(u,.4),hp=.04*_w(u,.9),lean=.03)
    elif name=='explain':w=_w(u,.7,.035);w2=_w(u,.7,.035,1.3);R((-.21,1.08+w,.27),'open',(.0,.35,.9),(-.3,-.85,.2));L((.21,1.08+w2,.27),'open',(.0,.35,.9),(.3,-.85,.2));q.update(lean=.05,hp=.05*_w(u,.9))
    elif name=='point':w=_w(u,.9,.008);R((-.17,1.23+w,.50),'point',(.05,.02,1),(-.6,.8,0),(-.6,-.6,.1));q.update(lean=.06,twist=.18,hy=-.1)
    elif name=='pointup':R((-.20,1.58,.22),'point',(0,1,.15),(0,.2,-1),(-.8,-.2,.2));q.update(hp=-.18)
    elif name=='scold':w=_w(u,1.8,.035);R((-.13,1.26+w,.34),'point',(.02,.75,.5),(-.4,.3,-.8));L((.235,.98,.03),'fist',(-.6,-.6,.2),(.4,.7,.2),(1,.1,-.3));q.update(lean=.10,hp=.05,twist=.1)
    elif name=='hips':B((.225,.99,.04),'rest',(-.55,-.55,.35),(.5,.6,-.1),(1,.1,-.45));q.update(hp=-.03)
    elif name=='fear':w=_w(u,7,.0035*e);B((.075,1.17+w,.20),'claw',(-.35,.85,.25),(.25,.1,-.9),(.6,-.8,.1));q.update(lean=-.07,dy=-.025,hp=.02,dx=w*.6,fl=(.075,0,.02))
    elif name=='shock':B((.115,1.40,.17),'open',(-.18,.95,-.15),(.35,.1,.9),(.7,-.7,.1));q.update(lean=-.10*ez,hp=-.05)
    elif name=='mouth':R((-.028,1.385,.205),'flat',(.75,.60,-.12),(-.3,.1,.95),(-.6,-.8,.1));L((.12,1.08,.17),'rest',(-.8,.3,.1),(.1,.3,.9));q.update(lean=-.05)
    elif name=='headhold':B((.165,1.515,.06),'claw',(-.35,.85,.12),(.8,.1,.45),(1,.05,.3));q.update(hp=.16,lean=.08)
    elif name=='cry':w=_w(u,1.6,.008);B((.062,1.40+w,.185),'flat',(-.22,.95,-.18),(.1,.1,.98),(.6,-.8,.1));q.update(hp=.28,lean=.10,dy=-.01+w)
    elif name=='namaste':B((.016,1.20,.225),'flat',(-.04,.98,.2),(1,.05,.05),(.9,-.4,-.1));q.update(hp=.12,lean=.04)
    elif name in('call','phone'):k2='r' if o.get('hand','r')=='r' else 'l';R((-.150,1.395,.075),'phone',(.10,.93,-.10),(-.92,.10,.12),(-.75,-.55,.45));q.update(hr=-.10,hy=q['hy']);L((.12,1.03,.20),'rest',(-.75,.35,.3),(.3,.5,.7)) if o.get('both') else None
    elif name=='phonelook':R((-.085,1.17,.285),'phone',(.12,.80,.45),(-.25,-.45,.85),(-.5,-.85,0));L((.045,1.12,.27),'point',(-.45,.45,.4),(.4,.4,.7),(.5,-.85,0)) if o.get('type') else None;q.update(hp=.26,lean=.05)
    elif name=='phoneshow':R((-.10,1.36,.46),'phone',(.05,.95,.10),(0,.1,-1));q.update(lean=.05)
    elif name=='torch':R((-.17,1.12,.38),'fist',(.0,-.02,1),(-.75,.65,0));q.update(lean=.05)
    elif name=='stop':w=_w(u,1.1,.012);B((.17,1.27+w,.46),'open',(0,.96,.22),(0,.25,-.95),(.7,-.7,0));q.update(lean=-.02)
    elif name=='stop1':w=_w(u,1.1,.012);R((-.13,1.30+w,.48),'open',(.03,.96,.22),(0,.25,-.95));q.update(lean=.02,twist=.12)
    elif name=='wave':w=_w(u,1.7,.09);R((-.30+w,1.62,.12),'open',(w*2.2,1,.1),(0,.1,-1),(-.9,-.3,.1));q.update(hp=-.04)
    elif name=='waveboth':w=_w(u,1.9,.10);B((.30+w,1.66,.12),'open',(.1+w,1,.1),(0,.1,-1),(.9,-.3,.1))
    elif name=='knock':w=max(0,_w(u,2.6,.075));R((-.13,1.36,.36+w),'fist',(.05,.35,.9),(-.2,.9,-.2));q.update(lean=.06)
    elif name=='bang':w=_w(u,2.3,.10);B((.16,1.36+abs(w)*.5,.34+w*.8),'fist',(0,.55,.8),(.2,.6,-.7));q.update(lean=.10+w*.3)
    elif name=='push':w=_w(u,.8,.02);B((.17,1.18,.44+w),'flat',(-.05,.85,.35),(0,.4,-.9),(.6,-.7,0));q.update(lean=.34,dy=-.06,dz=-.05,fl=(.09,0,.22),fr=(-.09,0,-.34),pr=-.45,hp=-.15)
    elif name=='pry':w=_w(u,1.2,.018);B((.075+w,1.16,.40),'claw',(-.15,.12,1),(.95,.1,.1),(.9,-.2,-.2));q.update(lean=.20,dy=-.05,fl=(.17,0,.12),fr=(-.17,0,-.14),yl=.4,yr=-.4,hr=_w(u,1.2,.03))
    elif name=='pull':B((.09,1.05,.33),'fist',(0,.05,1),(.8,.5,0));q.update(lean=-.25,dy=-.05,fl=(.09,0,.20),fr=(-.09,0,.02))
    elif name=='press':w=ez*(.10+.03*max(0,_w(u,2.2)));R((-.10,1.20,.34+w),'point',(.08,.05,1),(-.5,.85,0));q.update(lean=.05+.04*ez,twist=.15)
    elif name=='reach':R((-.12,1.18+.05*ez,.34+.18*ez),'open',(.05,.1,1),(-.7,.7,0));q.update(lean=.06+.12*ez,twist=.22*ez)
    elif name=='reachup':R((-.17,1.62+.10*ez,.20),'grip',(0,1,.12),(0,.1,-1),(-.9,-.2,.2));q.update(hp=-.22,dy=.01)
    elif name=='think':R((-.045,1.300,.195),'fist',(.35,.80,.0),(-.5,.0,.85),(-.4,-.9,.1));L((-.04,1.05,.18),'rest',(-.95,.05,.1),(.0,.5,.8));q.update(hp=.06,hr=.07)
    elif name=='fold':L((-.12,1.09,.185),'flat',(-.9,.15,-.2),(.1,.3,.9),(.9,-.5,.1));R((.12,1.055,.205),'flat',(.9,.10,-.2),(-.1,.3,.9),(-.9,-.5,.1));q.update(hp=-.02)
    elif name=='hold':B((.10,1.04,.27),'grip',(-.55,.15,.75),(.4,-.2,.6));q.update(lean=-.02)
    elif name=='holdone':R((-.15,1.05,.30),'grip',(.1,.05,1),(-.95,.2,0))
    elif name=='carry':R((-.235,.80,.05),'fist',(0,-1,.05),(-1,0,0));q.update(side=.05)
    elif name=='hug':B((.05,1.16,.32),'flat',(-.85,.1,.05),(.25,.2,.95),(1,-.1,.1));q.update(lean=.10,hr=.16,hp=.10)
    elif name=='grab':R((-.10,1.12,.42),'fist',(.05,0,1),(-.5,.85,0));L((.12,1.08,.38),'fist',(-.05,0,1),(.5,.85,0));q.update(lean=.12)
    elif name=='crouch':B((.10,1.05,.26),'relax');q.update(dy=-.42,dz=-.05,lean=.22,fl=(.12,0,.12),fr=(-.12,0,-.12),pr=-.55,hp=-.10)
    elif name=='squat':B((.12,.98,.34),'relax');q.update(dy=-.55,lean=.30,fl=(.13,0,.06),fr=(-.13,0,.06),yl=.35,yr=-.35,hp=-.18)
    elif name in('sit','sittalk','sitfear','drive','ride','sitcall','eat'):
        q.update(dy=-.40+.003*br,fl=(.10,0,.40),fr=(-.10,0,.40),lean=.03,sit=1);B((.115,.93,.30),'rest',(-.1,-.1,1),(.1,1,0))
        if name=='sittalk':w=_w(u,.6,.03);R((-.18,1.08+w,.30),'open',(.1,.35,.9),(-.35,-.8,.3))
        if name=='sitfear':w=_w(u,7,.003);B((.075,1.17+w,.20),'claw',(-.35,.85,.25),(.25,.1,-.9),(.6,-.8,.1));q.update(lean=-.05)
        if name=='sitcall':R((-.150,1.395,.075),'phone',(.10,.93,-.10),(-.92,.10,.12),(-.75,-.55,.45));q.update(hr=-.10)
        if name=='drive':a=_w(u,.35,.05);L((.155,1.10+a*.3,.44),'fist',(-.35,.5,.6),(.6,.55,-.3));R((-.155,1.10-a*.3,.44),'fist',(.35,.5,.6),(-.6,.55,-.3));q.update(lean=-.06)
        if name=='ride':B((.255,1.04,.42),'fist',(-.35,.05,.9),(.1,.95,.1),(.8,-.6,0));q.update(lean=.10,fl=(.13,.16,.22),fr=(-.13,.16,.22))
        if name=='eat':w=max(0,_w(u,.45));R((-.06,1.02+.30*w,.32-.10*w),'pinch',(.2,.4,.6),(-.5,.5,.3));q.update(hp=.12)
    elif name=='floor':q.update(dy=-.72,fl=(.20,0,.26),fr=(-.20,0,.26),lean=.05,yl=.9,yr=-.9);B((.16,.98,.24),'rest',(-.3,-.1,.9),(.2,.95,0))
    elif name=='kneel':q.update(dy=-.45,fl=(.10,.02,-.36),fr=(-.10,.02,-.36),pl=-1.2,pr=-1.2,lean=.05);B((.10,1.05,.28),'relax')
    elif name=='climb':w=_w(u,1.1,.5)+.5;B((.17,1.50+.03*_w(u,1.1),.34),'grip',(0,.55,.8),(0,.8,-.5),(.8,-.5,0));q.update(lean=.20,fl=(.10,.30*w,.22),fr=(-.10,0,.0),dy=.03*w,hp=-.25)
    elif name in('walk','run','sneak','stagger','walkcall','walkhold'):
        sp={'walk':1.0,'run':1.55,'sneak':.62,'stagger':.75}.get(name,1.0)*o.get('rate',1.);A=(u*sp)%1;rn=name=='run';st={'run':.42,'sneak':.24,'stagger':.20}.get(name,.27);lf={'run':.24,'sneak':.10}.get(name,.09)
        def ft(p):
            p%=1
            if p<.55:z=lerp(st,-st,p/.55);return z,0.,(-.35*(p/.55)**4 if not rn else -.6*(p/.55)**3)
            s_=(p-.55)/.45;return lerp(-st,st,float(sm(0,1,s_))),lf*math.sin(math.pi*s_)**.8,lerp(-.6 if not rn else -1.1,.25,s_)
        zl,yl_,pl=ft(A);zr,yr_,pr=ft(A+.5);q.update(fl=(.062,yl_,zl),fr=(-.062,yr_,zr),pl=pl,pr=pr,yl=.03,yr=-.03,dy=(-.035 if not rn else -.07)+(.016 if not rn else .045)*math.cos(A*4*math.pi+.6),lean={'run':.24,'sneak':.22}.get(name,.055),twist=.10*math.cos(A*2*math.pi),hy=-.06*math.cos(A*2*math.pi),side=.018*math.sin(A*2*math.pi));sw=math.cos(A*2*math.pi);am={'run':.30,'sneak':.05}.get(name,.16)
        if rn:L((.20,1.05+.10*sw*-.5,.12-am*sw),'fist',ep=(.5,-.2,-1));R((-.20,1.05+.10*sw*.5,.12+am*sw),'fist',ep=(-.5,-.2,-1))
        elif name=='sneak':B((.13,1.12,.30),'claw',(-.1,.5,.8),(.1,.7,-.6))
        else:L((.215,.82+.02*abs(sw),.05-am*sw));R((-.215,.82+.02*abs(sw),.05+am*sw))
        if name=='walkcall':R((-.150,1.395,.075),'phone',(.10,.93,-.10),(-.92,.10,.12),(-.75,-.55,.45))
        if name=='walkhold':B((.10,1.04,.27),'grip',(-.55,.15,.75),(.4,-.2,.6))
        if name=='stagger':q.update(side=.12*math.sin(A*2*math.pi),hr=.1*math.sin(A*2*math.pi+1))
    elif name=='leanwall':L((.12,1.05,.18),'rest');q.update(lean=-.12,hp=.06)
    elif name=='laugh':w=abs(_w(u,2.2));B((.13,1.02,.19),'rest',(-.7,.1,.5),(.2,.3,.9));q.update(lean=-.08+.05*w,hp=-.12+.06*w,dy=.01*w)
    elif name=='clap':w=abs(_w(u,2.0,.09));B((.02+w,1.18,.29),'flat',(-.05,.7,.7),(1,.1,0))
    elif name=='salute':R((-.125,1.565,.10),'flat',(.65,.62,.1),(-.3,.4,.8),(-1,.1,.2))
    elif name=='lie':q.update(lie=1);B((.13,1.05,.17),'rest',(-.7,.1,.2),(.2,.2,.9))
    elif name=='fall':q.update(dy=-.18*ez,lean=-.45*ez,fl=(.12,.05,.25),fr=(-.12,.12,.10));B((.34,1.35,.18),'open',(.4,.6,.3),(0,.3,-.9))
    else:raise SystemExit(f'unknown act "{name}"')
    return q
ACTS='stand talk explain point pointup scold hips fear shock mouth headhold cry namaste call phonelook phoneshow torch stop stop1 wave waveboth knock bang push pry pull press reach reachup think fold hold holdone carry hug grab crouch squat sit sittalk sitfear sitcall drive ride eat floor kneel climb walk run sneak stagger walkcall walkhold leanwall laugh clap salute lie fall'.split()
def mixpose(a,b,k):
    o={}
    for n in set(a)|set(b):
        x,y=a.get(n),b.get(n)
        if n in('sl','sr'):o[n]=tuple(lerp(np.array(HAND[x] if isinstance(x,str) else x),np.array(HAND[y] if isinstance(y,str) else y),k))
        elif x is None or y is None:o[n]=(x if k<.5 else y) if n[:2] in('fd','bk','ep') else (y if x is None else x)*(k if x is None else 1-k)
        elif isinstance(x,(tuple,list,np.ndarray)):o[n]=tuple(lerp(np.array(x),np.array(y),k))
        else:o[n]=lerp(x,y,k)
    return o
def ik(a,t,l1,l2,pole):
    d=t-a;L_=np.linalg.norm(d);m=(l1+l2)*.998
    if L_>m:t=a+d*m/L_;L_=m
    L_=max(L_,abs(l1-l2)+.01);d=nrm(t-a);c=np.clip((l1*l1+L_*L_-l2*l2)/(2*l1*L_),-1,1);p=np.asarray(pole,'f8');p=nrm(p-d*(p@d));return a+d*l1*c+p*l1*math.sqrt(1-c*c),t
def solve(pr,q,pos,face,look=None,hl=None,hr=None,seat=None):
    """pose + place -> joints in the world. look = world point for the eyes/head; hl/hr = world points for the hands (or (point, finger dir, back dir))"""
    S=pr.S;RY=ry(face);root=np.asarray(pos,'f8')
    if q.get('lie'):RY=RY@rx(-math.pi/2);root=root+V(0,.13*S,0)+ry(face)@V(0,0,.8)*S
    A=lambda p:RY@(np.asarray(p,'f8')*S)+root;D=lambda v:RY@np.asarray(v,'f8');J={}
    pel=A((q['dx'],.86+q['dy'],q['dz']));Rp=RY@ry(q['twist']*-.3)@rx(q['pelp']+q['lean']*.35)@rz(-q['side']*.5);Rc=RY@ry(q['twist'])@rx(q['lean'])@rz(-q['side']);J['pel'],J['Rp'],J['Rc']=pel,Rp,Rc
    mid=pel+Rp[:,1]*.16*S;J['che']=mid;nk=mid+Rc[:,1]*.255*S;J['neck']=nk;Q=lambda p:pel+Rc@((np.asarray(p,'f8')-(0,.86,0))*S)
    yw,pt=q['hy'],q['hp'];hc0=nk+Rc[:,1]*.19*S;gz=(0.,0.)
    if look is not None:
        d=RY.T@(np.asarray(look,'f8')-hc0);ty=math.atan2(d[0],d[2]);tp=-math.atan2(d[1],math.hypot(d[0],d[2]));ty=max(-2.0,min(2.0,ty));hy=max(-1.25,min(1.25,ty*.80));hp=max(-.65,min(.6,tp*.70));gz=(max(-.42,min(.42,(ty-hy)*1.1)),max(-.38,min(.38,-(tp-hp)*1.1)));yw=hy+q['hy']*.4;pt=hp+q['hp']*.4
    Rh=RY@ry(yw)@rx(pt+q['lean']*.15)@rz(q['hr']);J['Rh']=Rh;J['gaze']=gz;J['head']=nk+Rc[:,1]*.042*S+(Rc[:,1]*.45+Rh[:,1]*.55)*.150*S+Rh[:,2]*.012*S
    for sd,k,ov in((1,'l',hl),(-1,'r',hr)):
        w_=(.150-(.012 if pr.f else 0)+.02*pr.fat)*(.94 if pr.kid else 1);sh=mid+Rc[:,1]*.196*S+Rc[:,0]*sd*w_*S;tg=Q(q[k]);fd,bk,ep=q.get('fd'+k),q.get('bk'+k),q.get('ep'+k);fd=None if fd is None else Rc@np.asarray(fd,'f8');bk=None if bk is None else Rc@np.asarray(bk,'f8')
        if ov is not None:
            if isinstance(ov,(tuple,list)) and len(ov)==3 and np.ndim(ov[0])==1:tg,fd2,bk2=ov;fd=fd if fd2 is None else np.asarray(fd2,'f8');bk=bk if bk2 is None else np.asarray(bk2,'f8')
            else:tg=np.asarray(ov,'f8')
        pole=Rc@np.asarray(ep if ep is not None else (sd*.55,-.35,-.85),'f8');el,wr=ik(sh,np.asarray(tg,'f8'),.255*S,.240*S,pole);fa=nrm(wr-el);fd=fa if fd is None else nrm(fd)
        if fd@fa<-.1:fd=nrm(fd-fa*(fd@fa-.0))
        bk=Rc[:,0]*sd if bk is None else bk;y=bk-fd*(bk@fd);y=nrm(y) if np.linalg.norm(y)>1e-3 else nrm(np.cross(fd,Rc[:,0]));J['sh'+k],J['el'+k],J['wr'+k],J['Rw'+k]=sh,el,wr,np.stack([np.cross(y,fd),y,fd],1)
        J['Rw'+k]=np.stack([np.cross(y,fd),y,fd],1);hp_=pel+Rp@V(sd*.076*(1+.2*pr.fat),-.02,0)*S;f=q['f'+k];yw_=q['y'+k];p_=q['p'+k];ank=A((f[0],f[1]+.079,f[2]));Rf=RY@ry(yw_)@rx(-p_) if not q.get('lie') else RY@rx(-.3)
        if p_<0:ank=ank+V(0,.10*S*math.sin(min(1.2,-p_)),0) if f[1]<.03 else ank
        pole=RY@ry(yw_*1.4)@V(0,.25 if q.get('sit') or q['dy']<-.3 else .0,1);kn,ak=ik(hp_,ank,.385*S,.392*S,pole);J['hp'+k],J['kn'+k],J['ak'+k],J['Rf'+k]=hp_,kn,ak,Rf
    return J
