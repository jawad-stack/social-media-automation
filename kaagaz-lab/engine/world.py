"""Sets, props, vehicles and light. Every set is a function(w, o): w.g = triangles, w.m = colours, w.tex = boards, o = options."""
import math,random,numpy as np
from render import V,nrm,hexc,lerp,sm,rx,ry,rz,frame,Geo
WALLS=['#8fb7ad','#d9b48c','#b9a7d1','#e0c2a0','#9fb8d6','#cfa3a0','#a9c08f','#d8cfa8'];SHOPS=['SHARMA KIRANA','NEW STAR TAILORS','MOBILE REPAIR','GUPTA MITHAI','OM MEDICAL','LUCKY CYCLE','RAJU CHAI','VERMA BOOK DEPOT','JAI HARDWARE','PAYAL BEAUTY','FRESH JUICE','SONU ELECTRIC']
class World:
    def __init__(s,g,m,tex,cam=None,t=0.,seed=1):s.g,s.m,s.tex,s.eye,s.t,s.seed=g,m,tex,cam,t,seed;s.r=random.Random(seed);s.lights=[];s.env={};s.solid=[]
    def c(s,col,**k):return s.m(col,**k)
    def seen(s,axis,at,side):
        """is the camera on the room side of this wall? (walls between camera and scene are not drawn)"""
        return s.eye is None or (s.eye[axis]-at)*side>-.02
    def wall(s,a,b,h,mat,y=0.,holes=(),side=None,uv=1.,skirt=None,th=.0):
        """upright wall from a=(x,z) to b=(x,z). holes=[(from,to,bottom,top)] in metres along the wall"""
        a,b=np.array(a,'f8'),np.array(b,'f8');L=np.linalg.norm(b-a);d=(b-a)/L;cuts=sorted({0,L,*[q for h_ in holes for q in h_[:2]]});o=s.g.new()
        P=lambda u,v:(a[0]+d[0]*u,y+v,a[1]+d[1]*u)
        def q(u0,u1,v0,v1,mt=mat,oo=None):
            if u1-u0>1e-3 and v1-v0>1e-3:s.g.quad([P(u0,v0),P(u1,v0),P(u1,v1),P(u0,v1)],mt,o if oo is None else oo,uv=[(u0*uv,v0*uv),(u1*uv,v0*uv),(u1*uv,v1*uv),(u0*uv,v1*uv)])
        for u0,u1 in zip(cuts,cuts[1:]):
            H=[h_ for h_ in holes if h_[0]<=u0+1e-6 and h_[1]>=u1-1e-6];v=0
            for h_ in sorted(H,key=lambda z:z[2]):q(u0,u1,v,h_[2]);v=h_[3]
            q(u0,u1,v,h)
        if skirt:s.g.box(((a[0]+b[0])/2,y+.05,(a[1]+b[1])/2),(L if abs(d[0])>.5 else .03,.10,L if abs(d[1])>.5 else .03),skirt) if not holes else None
        return P
    def board(s,name,text,c,size,face=0.,bg='#f2f2ee',fg='#15151c',sub=None,border=None,emis=0.,px=512,depth=.05,frame_='#2a2a33'):
        W,H=size;i=s.tex.names.get(name)
        if i is None:i=s.tex.board(name,text,(px,max(32,int(px*H/W))),bg,fg,sub,border)
        return s.g.box(c,(W,H,depth),{'front':s.m('#ffffff',kind='tex',tex=i,emis=emis),'rest':s.m(frame_)},ry(face))
    def lamp(s,p,col,power=1.,range_=6.,**k):s.lights.append(dict(type='lamp',pos=tuple(p),color=col,power=power,range=range_,**k))
    def spot(s,p,d,col,power=1.,range_=8.,cone=50,**k):s.lights.append(dict(type='spot',pos=tuple(p),dir=tuple(d),color=col,power=power,range=range_,cone=cone,**k))
# ------------------------------------------------------------------ light moods
MOODS={
 'raat':dict(ambU='#4a5a9c',ambD='#2c2750',fog='#111b48',fogD=.035,fogS=4,skyT='#060a24',skyH='#1a2a6c',stars=.02,ink='#0b0a18'),
 'andhera':dict(ambU='#2c3770',ambD='#1a1838',fog='#0a1030',fogD=.05,fogS=3,skyT='#04071a',skyH='#101a48',stars=.015,ink='#070713'),
 'ghar':dict(ambU='#8a7f8c',ambD='#5a4a4c',fog='#1a1420',fogD=0,skyT='#070b26',skyH='#1c2a64',ink='#1a1014'),
 'din':dict(ambU='#aab8d8',ambD='#8a7d70',fog='#bcd3ea',fogD=.012,fogS=10,skyT='#4f93d8',skyH='#cfe6f5',stars=0,ink='#1c1418',vig=.6),
 'shaam':dict(ambU='#8d78a0',ambD='#5e4250',fog='#c9775a',fogD=.018,fogS=8,skyT='#3b3a78',skyH='#f09a5a',stars=0,ink='#1a0f18',vig=.8),
 'khatra':dict(ambU='#5a2f3c',ambD='#30182a',fog='#1a0a18',fogD=.02,skyT='#0a0618',skyH='#2a1030',ink='#10060c')}
# ------------------------------------------------------------------ props for the hand or the floor: f(w, R, p, size, o)
def _b(w,R,p,c,sz,mat,b=0.):w.g.box(np.asarray(R)@np.asarray(c,'f8')+p,sz,mat,R,b=b)
def p_phone(w,R,p,k,o):
    on=o.get('on',True);sc=o.get('screen');txt=o.get('text')
    if on and (sc or txt):
        n='ph_'+str(sc)+str(txt);i=w.tex.names.get(n)
        if i is None:
            i=w.tex.board(n,txt or '',(200,400),{'call':'#0f6b3f','red':'#c81e1e','map':'#cfe3c4','dark':'#14161f'}.get(sc,sc or '#14161f'),'#ffffff')
        fr=w.m('#ffffff',kind='tex',tex=i,emis=.9)
    else:fr=w.m('#bcd8ff' if on else '#15161c',emis=1.2 if on else 0)
    _b(w,R,p,(0,0,0),(.072*k,.150*k,.010*k),{'front':fr,'rest':w.m(o.get('case','#20222c'))})
    if on:q=R@V(0,0,.12)+p;w.lights.append(dict(type='lamp',pos=tuple(q),color='#a9c8ff',power=.8,range=1.1))
def p_torch(w,R,p,k,o):
    d=R[:,1];w.g.cyl(p-d*.07*k,p+d*.06*k,.017*k,w.m('#c9ccd4',spec=.5));w.g.cyl(p+d*.05*k,p+d*.10*k,.020*k,w.m('#c9ccd4',spec=.5),r2=.030*k);w.g.ball(p+d*.10*k,.026*k,w.m('#fff6d8',emis=1.5))
    if o.get('on',True):a=p+d*.11;w.g.beam(a,a+d*o.get('len',4.5),.03,1.0,'#fff0c0',.30);w.spot(a,d,'#ffe9b8',2.4,9,24);w.g.halo(a,.16,'#fff2cc',.8)
def p_bag(w,R,p,k,o):
    c=w.m(o.get('color','#b3261e'));_b(w,R,p,(0,-.17*k,0),(.27*k,.21*k,.10*k),c,.015*k);t=np.linspace(0,math.pi,11);w.g.tube(np.array([R@V(math.cos(q)*.075*k,-.07*k+math.sin(q)*.075*k,0)+p for q in t]),.007*k,c,7);_b(w,R,p,(0,-.13*k,.052*k),(.035*k,.028*k,.006*k),w.m('#f2c64a',spec=.7))
def p_jhola(w,R,p,k,o):
    g=w.g;c=w.m(o.get('color','#e8dcc0'),'#d8342f','bands',7);g.lathe(p+V(0,-.36*k,0),np.array([(.001,0),(.12,.01),(.15,.10),(.13,.22),(.10,.30),(.095,.31)])*k,c,16)
    for i in range(5):a=i*1.25;g.ball(p+V(math.sin(a)*.05,-.045,math.cos(a)*.05)*k,(.032*k,.045*k,.032*k),w.m(['#d8342f','#3f8f3a','#f29c1f','#7a3fb0','#3f8f3a'][i]),n=10,m=7)
    t=np.linspace(0,math.pi,9);g.tube(np.array([p+V(math.cos(q)*.07,-.06+math.sin(q)*.07,0)*k for q in t]),.007*k,c,6)
def p_parcel(w,R,p,k,o):_b(w,R,p,(0,0,0),(.28*k,.20*k,.22*k),w.m(o.get('color','#c99a63')),.004);_b(w,R,p,(0,0,0),(.05*k,.204*k,.224*k),w.m('#e9d3a6',line=False))
def p_cup(w,R,p,k,o):w.g.lathe(p-R[:,1]*.03*k,np.array([(.001,0),(.022,.002),(.030,.055),(.026,.055),(.020,.012)])*k,w.m(o.get('color','#c2653a')),14,R);w.g.ball(p+R[:,1]*.012*k,(.024*k,.003,.024*k),w.m('#8a5a2c',line=False),R,10,5)
def p_key(w,R,p,k,o):
    c=w.m('#f2c64a',spec=.8);t=np.linspace(0,2*math.pi,13);w.g.tube(np.array([p+R@V(math.cos(q)*.014,-.02+math.sin(q)*.014,0)*k for q in t]),.003*k,c,5,cap=(0,0))
    for a in(-.25,.25):w.g.tube([p+R@V(0,-.034,0)*k,p+R@V(math.sin(a)*.05,-.085,0)*k],.0045*k,c,6)
def p_lathi(w,R,p,k,o):w.g.tube([p-R[:,1]*o.get('down',.5)*k,p+R[:,1]*o.get('up',.8)*k],.015*k,w.m('#a8743c','#7d5226','wood',3),8)
def p_paper(w,R,p,k,o):_b(w,R,p,(0,0,0),(.15*k,.20*k,.004),w.m('#f7f3e6','#8a94a8','bands',34))
def p_diya(w,R,p,k,o):w.g.lathe(p,np.array([(.001,0),(.030,.004),(.045,.024),(.036,.022),(.001,.010)])*k,w.m('#b5562c'),14);flame(w,p+V(0,.045*k,.02*k),.030*k)
def p_steth(w,R,p,k,o):w.g.ball(p,(.02*k,.02*k,.01*k),w.m('#c9ccd4',spec=.6),R,10,6)
def p_plate(w,R,p,k,o):w.g.lathe(p,np.array([(.001,0),(.09,.002),(.11,.018),(.104,.018),(.085,.008),(.001,.006)])*k,w.m('#d5dae0',spec=.6),20,R);[w.g.ball(p+R@V(math.sin(i*2.1)*.045,.02,math.cos(i*2.1)*.045)*k,(.03*k,.014*k,.03*k),w.m(['#e8b04a','#f3e6c8','#7ea53a'][i]),R,10,6) for i in range(3)]
PROPS=dict(phone=p_phone,torch=p_torch,bag=p_bag,jhola=p_jhola,parcel=p_parcel,cup=p_cup,key=p_key,lathi=p_lathi,paper=p_paper,diya=p_diya,steth=p_steth,plate=p_plate)
def flame(w,p,s,blue=False):
    f=1+.12*math.sin(w.t*17+p[0]*9);w.g.lathe(p,np.array([(.001,-.1),(.30,.25),(.34,.55),(.16,1.15),(.001,1.6)])*[s,s*f],w.m('#4a8cff' if blue else '#ff9a1f',emis=1.6,line=False,kind='flat'),10);w.g.lathe(p,np.array([(.001,0),(.16,.3),(.14,.6),(.001,1.0)])*s,w.m('#dff0ff' if blue else '#fff0a0',emis=2,line=False,kind='flat'),8);w.g.halo(p+V(0,s*.6,0),s*5,'#5a9cff' if blue else '#ffb347',.7)
# ------------------------------------------------------------------ furniture
def at(x,z,face=0.,y=0.):return ry(face),V(x,y,z)
class Obj:
    """draw furniture in its own coordinates, then place it"""
    def __init__(s,w,x=0,z=0,face=0.,y=0.,R=None):s.w=w;s.g=Geo(w.m,w.g.top);s.R=ry(face) if R is None else R@ry(0);s.t=V(x,y,z);s.nl=len(w.lights)
    def __enter__(s):s.keep=s.w.g;s.w.g=s.g;return s.g
    def __exit__(s,*a):
        g=s.g.xform(s.R,s.t);k=s.keep;s.w.g=k
        for v,f in zip(g.v,g.f):k.v.append(v)
        k.f+= [f+k.n for f in g.f];k.fm+=g.fm;k.fo+=g.fo;k.n+=g.n;k.top=g.top;k.soft+=g.soft;k.glow+=g.glow
        for l in s.w.lights[s.nl:]:
            if 'pos' in l:l['pos']=tuple(s.R@np.asarray(l['pos'])+s.t)
            if 'dir' in l:l['dir']=tuple(s.R@np.asarray(l['dir']))
def sofa(w,x,z,face=0.,color='#8a3b46',seats=3):
    W=.62*seats+.30
    with Obj(w,x,z,face) as g:
        c=w.m(color);d=w.m(tuple(q*.8 for q in hexc(color)));g.box((0,.20,0),(W,.26,.80),d,b=.03);g.box((0,.55,-.32),(W,.62,.20),c,b=.05)
        for sd in(-1,1):g.box((sd*(W/2-.08),.38,.02),(.17,.46,.82),d,b=.05)
        for i in range(seats):g.box(((i-(seats-1)/2)*.62,.39,.06),(.60,.15,.62),c,b=.04)
        g.box((-W*.3,.60,-.10),(.36,.34,.12),w.m('#f0b429','#d8342f','flower',9),rx(-.25),b=.04)
def chair(w,x,z,face=0.,color='#c8372f'):
    with Obj(w,x,z,face) as g:
        c=w.m(color);g.box((0,.43,0),(.44,.04,.42),c,b=.01);g.box((0,.72,-.20),(.42,.50,.035),c,rx(-.12),b=.01)
        for a in(-1,1):
            for b in(-1,1):g.cyl((a*.19,0,b*.18),(a*.17,.42,b*.16),.018,c,8)
def table(w,x,z,face=0.,size=(1.2,.75,.7),color='#8a5a34'):
    with Obj(w,x,z,face) as g:
        c=w.m(color,tuple(q*.78 for q in hexc(color)),'wood',2.5);W,H,D=size;g.box((0,H-.025,0),(W,.05,D),c,b=.008)
        for a in(-1,1):
            for b in(-1,1):g.box((a*(W/2-.06),H/2-.03,b*(D/2-.06)),(.06,H-.05,.06),c)
def door(w,x,z,face=0.,open_=0.,color='#7a4a2c',plate=None,y=0.,W=.90,H=2.05,hinge=-1):
    """door in its frame; open_ 0..1 swings inward (towards +z of the door)"""
    with Obj(w,x,z,face,y) as g:
        c=w.m(color,tuple(q*.8 for q in hexc(color)),'wood',2);f=w.m(tuple(q*.62 for q in hexc(color)))
        for sd in(-1,1):g.box((sd*(W/2+.04),H/2,0),(.08,H,.14),f)
        g.box((0,H+.04,0),(W+.16,.08,.14),f)
        a=open_*1.5*-hinge;Q=ry(-a*1.0 if hinge<0 else -a);h=V(hinge*W/2,0,.03)
        def P(q):return Q@(V(*q)-h)+h
        g.box(P((0,H/2,.03)),(W,H-.01,.045),c,Q)
        for yy in(.55,1.45):g.box(P((0,yy,.055)),(W*.68,.62,.012),w.m(tuple(q*.88 for q in hexc(color))),Q)
        g.ball(P((-hinge*(W/2-.08),1.0,.085)),.028,w.m('#e2b13c',spec=.8))
        if plate:
            i=w.tex.names.get('dp'+plate)
            if i is None:i=w.tex.board('dp'+plate,plate,(256,96),'#f4ead0','#3a1f12')
            g.box(P((0,1.62,.068)),(.30,.11,.01),{'front':w.m('#ffffff',kind='tex',tex=i),'rest':f},Q)
def window(w,x,y,z,face=0.,W=1.2,H=1.1,curtain='#c2553f',lit=None,grill=True,night='#16255f'):
    with Obj(w,x,z,face,y) as g:
        g.box((0,0,-.03),(W,H,.02),w.m(lit or night,kind='flat',emis=0));f=w.m('#e8e2d2')
        for sd in(-1,1):g.box((sd*W/2,0,0),(.06,H+.06,.08),f);g.box((0,sd*H/2,0),(W+.06,.06,.08),f)
        if grill:
            for i in range(1,6):g.cyl((-W/2+W*i/6,-H/2,.01),(-W/2+W*i/6,H/2,.01),.009,w.m('#3a3f4c'),6)
        if curtain:
            for sd in(-1,1):
                q=np.linspace(0,1,17);P=np.array([[V(sd*(W/2+.12-u*W*.30),v,.09+.028*math.cos(u*22)) for u in q] for v in(H/2+.14,0,-H/2-.18)]);g.grid(P,w.m(curtain),flip=sd<0)
            g.cyl((-W/2-.2,H/2+.16,.09),(W/2+.2,H/2+.16,.09),.014,w.m('#7a4a2c'),8)
def fan(w,x,y,z,spin=True):
    with Obj(w,x,z,(w.t*9 if spin else .4),y) as g:
        g.cyl((0,0,0),(0,.30,0),.015,w.m('#d9d4c8'),8);g.lathe((0,-.05,0),[(.001,-.04),(.08,-.02),(.09,.03),(.001,.06)],w.m('#e9e4d6'))
        for i in range(3):a=i*2.094;g.box((math.sin(a)*.38,0,math.cos(a)*.38),(.13,.012,.58),w.m('#c9b48c'),ry(a))
def tube(w,x,y,z,face=0.,L=1.1,on=1.,col='#eaf4ff'):
    with Obj(w,x,z,face,y) as g:
        g.box((0,.03,-.02),(L+.1,.05,.05),w.m('#e2e2de'));g.cyl((-L/2,0,.02),(L/2,0,.02),.017,w.m(lerp(np.array(hexc('#8a90a0')),np.array(hexc(col)),on),emis=1.2*on,kind='flat' if on>.3 else 'plain'),8)
        if on>.1:g.halo((0,0,.04),.55,col,.55*on)
def cylinder(w,x,z,color='#c8261e',y=0.):
    with Obj(w,x,z,0,y) as g:
        c=w.m(color,spec=.2);g.lathe((0,0,0),[(.13,0),(.135,.04),(.155,.07),(.165,.12),(.165,.42),(.14,.52),(.07,.56),(.05,.58)],c,22);g.cyl((0,.56,0),(0,.64,0),.03,w.m('#d9b45a',spec=.6));t=np.linspace(.4,5.9,15);g.tube(np.array([V(math.cos(q)*.10,.68,math.sin(q)*.10) for q in t]),.013,c,7)
        for q in(.4,2.2,4.1,5.9):g.cyl((math.cos(q)*.10,.53,math.sin(q)*.10),(math.cos(q)*.10,.68,math.sin(q)*.10),.010,c,6)
def tree(w,x,z,h=4.,seed=0,color='#1f4a38',k=1.):
    r=random.Random(seed);g=w.g;g.tube([(x,0,z),(x+.1,h*.35,z),(x+.05,h*.6,z+.05)],[.16*k,.11*k,.07*k],w.m('#4a3226'),8);o=g.new()
    for i in range(6):g.ball((x+r.uniform(-.8,.8)*k,h*r.uniform(.58,.98),z+r.uniform(-.7,.7)*k),(r.uniform(.6,1.)*k,r.uniform(.45,.75)*k,r.uniform(.6,1.)*k),w.m(tuple(q*r.uniform(.85,1.12) for q in hexc(color))),n=9,m=7,oid=o)
def dog(w,x,z,face=0.,color='#c58a4a',act='stand',seed=0,eyes=True):
    t=w.t+seed*.7;r=random.Random(seed)
    with Obj(w,x,z,face) as g:
        c=w.m(color);d=w.m('#f3e6d0');run=act=='run';sit=act=='sit';b=.04*math.sin(t*14) if run else 0;by=.40+b;tail=.5*math.sin(t*9)
        g.tube([(0,by-(.10 if sit else 0),-.26),(0,by,-.05),(0,by+(.10 if sit else .02),.20)],[.095,.11,.115],c,12)
        for sd in(-1,1):
            for zz,ph in((.20,0),(-.22,2.2)):
                sw=.16*math.sin(t*14+ph+sd*.5) if run else 0;g.tube([(sd*.065,by-.03,zz),(sd*.07,by*.5,zz+.02+sw*.5),(sd*.07,.02,zz+sw)],[.045,.032,.028],c,8);g.ball((sd*.07,.022,zz+sw+.02),(.034,.024,.045),d,n=8,m=6)
        h=V(0,by+.24+(.10 if sit else 0),.33);g.tube([(0,by+.05,.20),h],[.085,.07],c,10);g.ball(h,(.10,.095,.105),c);g.tube([h+(0,-.02,.05),h+(0,-.035,.16)],[.058,.040],d,10);g.ball(h+(0,-.012,.195),(.022,.018,.016),w.m('#15110f'),n=8,m=6)
        ang=act in('bark','growl');op=.045*(abs(math.sin(t*9)) if act=='bark' else .5) if ang else .0
        if ang:g.tube([h+(0,-.06-op,.06),h+(0,-.075-op,.145)],[.040,.026],d,8);g.box(h+(0,-.058-op*.4,.125),(.05,.03+op,.03),w.m('#8c1c22',line=False));[g.tube([h+(sd*.022,-.050,.165),h+(sd*.022,-.074,.165)],[.007,.001],w.m('#ffffff'),5) for sd in(-1,1)]
        for sd in(-1,1):
            g.tube([h+(sd*.055,.07,-.01),h+(sd*.085,.15,-.02)],[.036,.006],c,8);g.ball(h+(sd*.045,.028,.080),(.024,.026,.016),w.m('#fdfdf8' if not ang else '#c8ffd0',emis=.3 if not ang else 1.),n=10,m=7);g.ball(h+(sd*.047,.028,.093),(.012,.015,.008),w.m('#17100c',line=False),n=8,m=6)
        g.tube([(0,by+.03,-.33),(tail*.08,by+.16,-.42),(tail*.16,by+.26,-.40)],[.030,.024,.010],c,8)
# ------------------------------------------------------------------ vehicles (front = +z)
def _wheel(g,w,x,y,z,r,spin=0.,wd=.16):
    g.cyl((x-wd/2,y,z),(x+wd/2,y,z),r,w.m('#1b1b20'),18);
    for sd in(-1,1):
        g.cyl((x+sd*wd/2,y,z),(x+sd*(wd/2+.012),y,z),r*.62,w.m('#aeb6c2',spec=.4),14)
        for i in range(5):a=spin+i*1.2566;g.ball((x+sd*(wd/2+.014),y+math.sin(a)*r*.36,z+math.cos(a)*r*.36),(.008,r*.10,r*.10),w.m('#1b1b20',line=False),n=6,m=5)
def car(w,x=0,z=0,face=0.,color='#d9dde4',light=True,spin=0.,brake=False,roof=True,indicator=False,plate='HR 26 AB 1408'):
    """open car body with a real interior: driver seat is at x=-.36 (right-hand drive), z=.10; seats 0.5 m high"""
    with Obj(w,x,z,face) as g:
        c=w.m(color,spec=.35);d=w.m('#23252e');W=1.56
        def loft(P,mat,o=None):
            P=np.array(P,'f8');return g.grid(P,mat,oid=o)
        o=g.new()
        for sd in(-1,1):   # sides with cut-out windows
            X=sd*W/2;g.box((X,.52,.0),(.06,.50,2.0),c,oid=o,b=.01);g.box((X,.50,1.42),(.06,.42,.92),c,oid=o,b=.01);g.box((X,.52,-1.38),(.06,.48,.80),c,oid=o,b=.01)
            for z0,y0,z1,y1 in((.98,.76,.46,1.42),(-.12,.76,-.12,1.42),(-1.30,.76,-1.10,1.42)):g.tube([(X,y0,z0),(X*.94,y1,z1)],.032,c,8)
            g.tube([(X*.94,1.42,.48),(X*.94,1.44,-.3),(X*.94,1.42,-1.12)],.035,c,8);g.box((X+sd*.10,.86,.78),(.16,.11,.06),c,b=.015)
            for z0 in(.45,-.65):g.box((X+sd*.032,.66,z0-.38),(.012,.025,.12),d)
            for z0 in(1.30,-1.22):_wheel(g,w,sd*(W/2-.05),.29,z0,.29,spin)
        g.box((0,.24,0),(W,.06,3.6),d);loft([[(-W/2,.72,1.86),(W/2,.72,1.86)],[(-W/2,.76,1.0),(W/2,.76,1.0)]],c,o);g.box((0,.52,1.87),(W,.40,.05),c,b=.02);g.box((0,.52,-1.80),(W,.46,.05),c,b=.02);loft([[(-W/2,.76,-1.32),(W/2,.76,-1.32)],[(-W/2,.75,-1.80),(W/2,.75,-1.80)]],c,o)
        if roof:g.grid(np.array([[(xx,1.45+.045*math.cos(xx/W*2.6),zz) for xx in np.linspace(-W*.47,W*.47,7)] for zz in(.50,.0,-.6,-1.14)]),c,flip=False)
        g.box((0,.34,1.91),(W*1.01,.15,.08),d,b=.02);g.box((0,.34,-1.85),(W*1.01,.15,.08),d,b=.02);g.box((0,.55,1.905),(.60,.13,.02),d)
        i=w.tex.names.get('pl'+plate)
        if i is None:i=w.tex.board('pl'+plate,plate,(256,64),'#f6f6f2','#15151c')
        for zz,f in((1.955,0),(-1.895,math.pi)):g.box((0,.35,zz),(.42,.10,.01),{'front':w.m('#ffffff',kind='tex',tex=i),'rest':d},ry(f))
        for sd in(-1,1):
            g.ball((sd*.60,.60,1.87),(.13,.085,.05),w.m('#fff8df',emis=1.4 if light else .1));g.box((sd*.64,.62,-1.83),(.20,.12,.03),w.m('#e01b1b',emis=1.6 if brake else .5),b=.01)
            if light:g.halo((sd*.60,.60,1.95),.42,'#fff0c8',.75);g.beam((sd*.55,.60,1.95),(sd*.8,.25,7.5),.08,1.1,'#ffeec0',.16)
            if brake:g.halo((sd*.64,.62,-1.88),.35,'#ff2a1a',.7)
            if indicator and (w.t*1.5)%1<.5:g.halo((sd*.74,.60,1.86),.25,'#ff9a1a',.9);g.halo((sd*.74,.60,-1.82),.25,'#ff9a1a',.9)
        if light:w.spot((0,.7,2.0),(0,-.10,1),'#ffeec8',2.6,14,34)
        # inside
        for xx in(-.36,.36):
            for zz in(.02,-.88):
                g.box((xx,.46,zz+.08),(.52,.16,.50),w.m('#3a3f52'),b=.04);g.box((xx,.82,zz-.20),(.50,.62,.13),w.m('#3a3f52'),rx(-.14),b=.05);g.box((xx,1.20,zz-.27),(.26,.17,.09),w.m('#2f3344'),rx(-.1),b=.03)
        g.box((0,.80,.86),(W*.94,.22,.30),w.m('#2b2320'),b=.04);t=np.linspace(0,2*math.pi,21);R=rx(-.95);q=np.array([R@V(math.cos(a)*.17,0,math.sin(a)*.17) for a in t])
        cc=V(-.36,.98,.60);R=frame(nrm(V(0,.42,-.9)));g.tube(np.array([cc+R@V(math.cos(a)*.17,math.sin(a)*.17,0) for a in t]),.016,w.m('#16161b'),8,cap=(0,0));g.ball(cc,(.05,.05,.03),w.m('#16161b'),R);g.tube([cc,cc+(0,-.14,.22)],.02,d,7)
        for xx in(-.42,-.28):g.cyl((xx,.90,.705),(xx,.90,.700),.052,w.m('#f3f1e6',emis=.8),14)
        g.box((0,.84,.70),(.24,.09,.02),w.m('#12b8a6',emis=.7));g.box((0,1.36,.52),(.26,.08,.03),d,b=.01)
        if roof:
            gl=lambda P,a:g.veil(np.array(P),'#a9c4ff',a)
            gl([[(-W*.45,1.40,.50),(W*.45,1.40,.50)],[(-W*.49,.78,.98),(W*.49,.78,.98)]],.10)
def scooty(w,x=0,z=0,face=0.,color='#1f8a9c',light=True,spin=0.,plate='UP 14 K 2207'):
    """seat 0.76 high at z=-.12 (driver) and z=-.45 (pillion), handle at y=1.0 z=.42"""
    with Obj(w,x,z,face) as g:
        c=w.m(color,spec=.3);d=w.m('#23252e')
        for zz in(.58,-.58):_wheel(g,w,0,.23,zz,.23,spin,.10)
        g.tube([(0,.30,-.70),(0,.52,-.52),(0,.60,-.20),(0,.50,.02)],[[.12,.13],[.18,.17],[.14,.16],[.10,.12]],c,14,up=(1,0,0));g.box((0,.27,.14),(.34,.06,.48),d,b=.02);g.box((0,.70,-.30),(.27,.10,.70),w.m('#2b2320'),b=.04)
        g.tube([(0,.28,.42),(0,.62,.40),(0,.92,.36)],[[.19,.05],[.20,.06],[.13,.06]],c,14,up=(0,0,1));g.tube([(0,.40,.62),(0,.52,.60),(0,.42,.42)],[.07,.09,.05],c,10);g.box((0,1.0,.36),(.24,.14,.14),c,b=.03)
        for sd in(-1,1):g.tube([(sd*.08,1.0,.34),(sd*.24,1.03,.28),(sd*.36,1.01,.24)],.016,d,8);g.tube([(sd*.24,1.03,.28),(sd*.37,1.01,.235)],.022,d,8);g.tube([(sd*.20,1.03,.29),(sd*.25,1.22,.27)],.007,d,6);g.ball((sd*.26,1.25,.26),(.055,.04,.014),w.m('#aab8cc',spec=.5))
        g.ball((0,1.0,.44),(.07,.06,.03),w.m('#fff8df',emis=1.4 if light else .1));g.box((0,.52,-.76),(.16,.08,.03),w.m('#e01b1b',emis=.7),b=.01)
        i=w.tex.names.get('pl'+plate)
        if i is None:i=w.tex.board('pl'+plate,plate,(256,64),'#f6f6f2','#15151c')
        g.box((0,.42,-.78),(.26,.07,.01),{'front':w.m('#ffffff',kind='tex',tex=i),'rest':d},ry(math.pi))
        if light:g.halo((0,1.0,.48),.40,'#fff0c8',.8);g.beam((0,1.0,.48),(0,.3,5.5),.05,1.0,'#ffeec0',.18);w.spot((0,1.0,.5),(0,-.14,1),'#ffeec8',2.2,10,30)
def truck(w,x=0,z=0,face=0.,color='#d8622a',light=True,spin=0.):
    with Obj(w,x,z,face) as g:
        c=w.m(color);b=w.m('#7a4a2c','#5d3720','stripes',4);d=w.m('#1c1c22');y=w.m('#f2b632')
        g.box((0,1.55,1.9),(2.2,1.9,1.5),c,b=.06);g.box((0,2.62,1.75),(2.2,.30,1.3),w.m('#1f5a8a'),b=.04);g.box((0,1.85,2.66),(1.9,.70,.02),w.m('#1a2238',spec=.5));g.box((0,1.2,2.67),(1.5,.36,.03),d);g.box((0,.68,2.72),(2.25,.24,.14),y,b=.03)
        g.box((0,1.85,-1.5),(2.3,2.1,5.0),b,b=.02);g.box((0,1.0,-1.5),(2.34,.12,5.02),y);g.box((0,2.85,-1.5),(2.34,.12,5.02),y)
        w.board('truckb','HORN PLEASE',(0,1.55,-4.03),(1.6,.42),math.pi,'#1f5a8a','#ffe25a',px=512,depth=.02)
        for sd in(-1,1):
            g.ball((sd*.80,1.0,2.68),(.16,.16,.06),w.m('#fff8df',emis=1.6 if light else .1));g.box((sd*.95,.95,-4.02),(.24,.14,.04),w.m('#e01b1b',emis=.9))
            for zz in(1.7,-2.4,-3.3):_wheel(g,w,sd*1.0,.50,zz,.50,spin,.30)
            if light:g.halo((sd*.80,1.0,2.8),.95,'#fff0c8',1.);g.beam((sd*.80,1.0,2.8),(sd*1.4,.2,14),.15,2.2,'#ffeec0',.20)
        if light:w.spot((0,1.1,2.9),(0,-.07,1),'#ffeec8',3.4,24,36)
def auto(w,x=0,z=0,face=0.,light=True,spin=0.):
    with Obj(w,x,z,face) as g:
        y=w.m('#f2b61e');k=w.m('#1f3a2c');d=w.m('#1c1c22');g.box((0,.45,-.35),(1.24,.42,1.5),k,b=.05);g.box((0,.72,-.95),(1.22,.60,.10),k);g.tube([(0,.35,1.12),(0,.75,1.02),(0,1.05,.86)],[[.12,.34],[.10,.46],[.05,.52]],y,14,up=(1,0,0));g.box((0,1.72,-.15),(1.28,.10,1.9),y,b=.05);g.box((0,.62,-.45),(1.05,.14,.50),d,b=.03);g.box((0,.95,-.78),(1.05,.50,.12),d,b=.03)
        for sd in(-1,1):g.tube([(sd*.52,1.02,.84),(sd*.56,1.70,.62)],.028,k,8);g.tube([(sd*.58,.6,-.95),(sd*.58,1.70,-.95)],.028,k,8);_wheel(g,w,sd*.55,.22,-.62,.22,spin,.12)
        _wheel(g,w,0,.22,1.05,.22,spin,.12);g.ball((0,.72,1.16),(.09,.09,.05),w.m('#fff8df',emis=1.3 if light else .1));w.g.halo((0,.72,1.22),.35,'#fff0c8',.7) if light else None
VEHICLES=dict(car=car,scooty=scooty,truck=truck,auto=auto)
# ------------------------------------------------------------------ sets
def s_lift(w,o):
    """lift cabin (1.7 x 1.5 x 2.3, centre 0,0) + corridor behind the doors (+z). open 0..1, gap = corridor floor height above the cabin floor, num = floor shown, power 0/1, outer 0..1"""
    g=w.g;m=w.m;op=float(o.get('open',0));gap=float(o.get('gap',0));on=float(o.get('power',1));W,D,H=1.7,1.5,2.3;st=m(o.get('wall','#8f9bb0'),tuple(q*.93 for q in hexc(o.get('wall','#8f9bb0'))),'stripes',3.2,spec=.12);dk=m('#4a5266');T=m('#c9ced8',spec=.5)
    ec=lambda ax,atv,sd:w.seen(ax,atv,sd)
    g.quad([(-W/2,0,D/2),(W/2,0,D/2),(W/2,0,-D/2),(-W/2,0,-D/2)],m('#5b4a44','#6d5a52','tiles',3.5),uv=[(-.8,0),(.8,0),(.8,1.5),(-.8,1.5)])
    if ec(2,-D/2,1):
        w.wall((-W/2,-D/2),(W/2,-D/2),H,st,uv=1);g.box((0,1.45,-D/2+.012),(W*.72,1.15,.02),{'front':m('#aebfda','#d5e0f0','diagonal',1.2,spec=.3,line=False),'rest':T})
        g.tube([(-W*.42,.92,-D/2+.07),(W*.42,.92,-D/2+.07)],.020,T,10)
    for sd in(-1,1):
        if ec(0,sd*W/2,-sd):w.wall(*(((-W/2,D/2),(-W/2,-D/2)) if sd<0 else ((W/2,-D/2),(W/2,D/2))),H,st,uv=1);g.tube([(sd*(W/2-.07),.92,-D*.42),(sd*(W/2-.07),.92,D*.30)],.020,T,10)
    if ec(1,H,-1):
        g.quad([(-W/2,H,-D/2),(W/2,H,-D/2),(W/2,H,D/2),(-W/2,H,D/2)],m('#39405a'));g.box((0,H-.02,0),(1.0,.04,.6),m('#fff3d6' if on>.5 else '#5a2a2a',emis=1.3 if on>.5 else .2,kind='flat'))
        g.box((.62,H-.03,.5),(.12,.05,.12),m('#ff3a2a',emis=1.5 if on<.5 and (w.t*1.6)%1<.6 else .1))
    fr=D/2;dw=.90
    front=ec(2,D/2,-1);out=o.get('corridor',True)
    if front:
        for sd in(-1,1):g.box((sd*(dw/2+(W-dw)/4),H/2,fr),((W-dw)/2,H,.08),st)
        g.box((0,2.17,fr),(dw,.26,.08),st);w.board('num%s%s'%(o.get('num','3'),on>.5),str(o.get('num','3')),(0,2.18,fr-.05),(.34,.18),math.pi,'#120c0c','#ff5a2a' if on>.5 else '#5a2018',emis=1.0 if on>.5 else .1,px=200,depth=.02)
        px=(W/2-.21);g.box((px,1.20,fr-.055),(.22,.62,.03),T)   # button panel, on the right when you face the door from inside = +x? seen from inside
        for i in range(8):
            g.cyl((px-.045+.09*(i%2),1.02+.095*(i//2),fr-.072),(px-.045+.09*(i%2),1.02+.095*(i//2),fr-.090),.030,m('#ffd98a' if o.get('lit')==i else '#eef1f6',emis=1.2 if o.get('lit')==i else .15),12)
        g.cyl((px,.94,fr-.072),(px,.94,fr-.094),.034,m('#e02a1c',emis=1.4 if o.get('alarm') else .25),14)
        if o.get('alarm'):g.halo((px,.94,fr-.11),.20,'#ff3a1a',.9*(.5+.5*math.sin(w.t*12)))
    if out and not front:   # cabin front seen from the corridor: its top edge comes down when the lift sinks
        g.box((0,2.17,fr),(dw+.3,.26,.10),m('#6b7690','#5d6780','stripes',6));g.box((0,2.045,fr+.052),(dw+.3,.035,.012),m('#f0b52a','#22222a','diagonal',9));[g.box((sd*(dw/2+.10),1.02,fr),(.20,2.04,.08),st) for sd in(-1,1)]
    if o.get('doors',front):   # doors (doors=1 shows them even when the camera looks in from outside)
        for sd in(-1,1):
            x=sd*(dw/4+op*dw/2*.96);g.box((x,1.02,fr-.0),(dw/2,2.04,.035),m('#a7b1c4',tuple(q*.94 for q in hexc('#a7b1c4')),'stripes',4,spec=.15));g.box((x-sd*(dw/4-.008),1.02,fr-.02),(.012,2.04,.012),m('#23262f'))
    if out:   # corridor
        if gap:g.box((0,H+1.0,fr+.02),(W+.6,2.0,.02),m('#15131f'));g.box((0,-1.0,fr+.02),(W+.6,2.0,.02),m('#15131f'))
        Z0,Z1=fr+.14,fr+4.6;X=3.2;wl=m(o.get('paint','#7fa79b'));wl2=m(tuple(q*.62 for q in hexc(o.get('paint','#7fa79b'))));fl=m('#a99a88','#94856f','tiles',2.0);y=gap;CH=2.75
        g.quad([(-X,y,Z1),(X,y,Z1),(X,y,Z0),(-X,y,Z0)],fl,uv=[(-X,Z1),(X,Z1),(X,Z0),(-X,Z0)])
        if gap:g.box((0,y-.16,Z0-.02),(1.8,.32,.06),m('#f0b52a','#22222a','diagonal',5));g.box((0,(y-.32)/2 if gap>0 else y-1,Z0-.0),(1.8,max(.05,abs(y)-.32) if gap>0 else 1.6,.05),m('#6b6660','#8d877f','bricks',3.6))
        hl=dw/2+.05;P=[(X-hl,X+hl,0,2.08)]
        if ec(2,Z0,1):   # wall that holds the lift, seen from the corridor
            w.wall((-X,Z0),(X,Z0),CH,wl,y,holes=P);g.box((0,y+2.12,Z0+.02),(dw+.24,.10,.08),T)
            for sd in(-1,1):g.box((sd*(dw/2+.09),y+1.04,Z0+.02),(.10,2.08,.08),T)
            g.box((dw/2+.34,y+1.15,Z0+.02),(.10,.24,.03),T);g.cyl((dw/2+.34,y+1.18,Z0+.03),(dw/2+.34,y+1.18,Z0+.05),.024,m('#ffd98a',emis=1.));w.board('liftb','LIFT',(0,y+2.40,Z0+.04),(.62,.20),0,'#1f2a4d','#ffe9b0',px=256)
            oo=float(o.get('outer',op))
            for sd in(-1,1):g.box((sd*(dw/4+oo*dw/2*.96),y+1.02,Z0-.03),(dw/2,2.04,.03),m('#b9925a',tuple(q*.9 for q in hexc('#b9925a')),'stripes',3))
        if ec(2,Z1,-1):
            w.wall((X,Z1),(-X,Z1),CH,wl,y,holes=[(1.0,1.98,0,2.12),(4.4,5.38,0,2.12)])
            door(w,X-1.49,Z1+.02,math.pi,o.get('door1',0),'#7a4a2c',o.get('name1','302  MEHRA'),y);door(w,X-4.89,Z1+.02,math.pi,o.get('door2',0),'#5a6a3c',o.get('name2','303  JOSHI'),y)
            g.box((X-1.49,y+1,Z1+.9),(1.6,2.4,.04),m('#ffd9a0',emis=.6,kind='flat')) if o.get('door1',0)>.05 else None
        for sd in(-1,1):
            if ec(0,sd*X,-sd):w.wall(*(((-X,Z1),(-X,Z0)) if sd<0 else ((X,Z0),(X,Z1))),CH,wl2,y)
        if ec(1,y+CH,-1):g.quad([(-X,y+CH,Z0),(X,y+CH,Z0),(X,y+CH,Z1),(-X,y+CH,Z1)],m('#d6cfc0'))
        tube(w,.6,y+CH-.10,Z0+2.2,0,1.2,float(o.get('hall',1)),'#ffe2b0')
        w.lamp((.6,y+2.45,Z0+2.2),'#ffd9a0',1.25*float(o.get('hall',1)),6.5)
        with Obj(w,-2.5,Z0+.55,0,y) as q:q.lathe((0,0,0),[(.12,0),(.17,.05),(.19,.30),(.17,.32),(.14,.28)],m('#b5562c'));[q.tube([(0,.28,0),(math.sin(a)*.14,.62,math.cos(a)*.14),(math.sin(a)*.34,.80,math.cos(a)*.34)],[[.012,.01],[.05,.008],[.004,.002]],m('#2f7a3f'),6) for a in np.linspace(0,5.6,7)]
    if on>.5:w.spot((0,H-.06,.0),(0,-1,.02),'#ffe9c4',.80,4.8,72,shadow=o.get('shadow','lift')=='lift');w.lamp((0,1.75,1.7 if not out else -.3),'#ffe2b8',1.05 if not out else .55,4.2)
    else:
        f=.75+.25*math.sin(w.t*5);w.spot((.55,H-.08,.45),(-.32,-1,-.42),'#ff8450',1.15*f,4.8,74,shadow=o.get('shadow','lift')=='lift');w.lamp((-.5,1.5,-.4),'#6a86f0',.75,2.8);(w.lamp((.3,1.55,1.9),'#ff9a6a',.55,3.6) if not out else None)
    w.env.update(MOODS['ghar'] if on>.5 else dict(MOODS['khatra'],ambU='#6a5a8a',ambD='#45304e'));w.solid=[]
def s_ghar(w,o):
    """drawing room 5.2 x 4.4. sofa back wall, tv left, door right (open 0..1), window back. light 0..1"""
    g=w.g;m=w.m;r=w.r;on=float(o.get('light',1));W,D,H=5.2,4.4,2.8;pc=o.get('paint') or r.choice(WALLS);wl=m(pc,tuple(q*.95 for q in hexc(pc)),'worn',1.2);sk=m(tuple(q*.55 for q in hexc(pc)))
    g.quad([(-W/2,0,D/2),(W/2,0,D/2),(W/2,0,-D/2),(-W/2,0,-D/2)],m('#c9b79c','#b8a486','tiles',1.7),uv=[(-W/2,D/2),(W/2,D/2),(W/2,-D/2),(-W/2,-D/2)]);g.box((0,.008,.55),(2.5,.014,1.6),m('#8c2f3b','#e0b04a','flower',3.2))
    if w.seen(2,-D/2,1):
        w.wall((-W/2,-D/2),(W/2,-D/2),H,wl,skirt=sk);window(w,1.25,1.55,-D/2+.04,0,1.3,1.15,o.get('curtain') or r.choice(['#c2553f','#3f7a8c','#8c6a2f','#6a3f8c']))
        for i,(x,y,a,b) in enumerate(((-1.5,1.75,.46,.58),(-.95,1.95,.30,.36),(-.95,1.55,.30,.30))):g.box((x,y,-D/2+.025),(a,b,.03),m('#6b4226'));g.box((x,y,-D/2+.042),(a-.07,b-.07,.01),m(['#e8d9b8','#c9dbe8','#e8c9c0'][i],['#a8622f','#3f6b8a','#8a2f3b'][i],'blotch',6))
        sofa(w,-.55,-D/2+.55,0,o.get('sofa') or r.choice(['#8a3b46','#3f5f7a','#6b7a3f','#a0622f']))
    if w.seen(0,-W/2,1):
        w.wall((-W/2,D/2),(-W/2,-D/2),H,wl,skirt=sk);table(w,-W/2+.28,.1,math.pi/2,(1.5,.50,.42),'#5a3a26');tv=o.get('tv',1);g.box((-W/2+.10,1.10,.1),(.05,.66,1.12),{'right':m('#8fc3ff' if tv else '#14161c',emis=.9 if tv else 0,kind='flat' if tv else 'plain'),'rest':m('#15161b')})
        if tv:w.lamp((-W/2+.7,1.1,.1),'#7fb0ff',.7,3.2)
    if w.seen(0,W/2,-1):w.wall((W/2,-D/2),(W/2,D/2),H,wl,holes=[(2.6,3.58,0,2.13)]);door(w,W/2+.02,-D/2+3.09,-math.pi/2,o.get('door',0),'#7a4a2c')
    if w.seen(2,D/2,-1):w.wall((W/2,D/2),(-W/2,D/2),H,wl,skirt=sk);g.box((-1.3,1.0,D/2-.32),(.95,2.0,.55),m('#6b4a30','#5a3c26','wood',2),b=.01);w.board('cal','2027',(1.0,1.6,D/2-.02),(.42,.55),math.pi,'#f6f0e0','#c8261e',sub='JANUARY',px=200)
    if w.seen(1,H,-1):g.quad([(-W/2,H,-D/2),(W/2,H,-D/2),(W/2,H,D/2),(-W/2,H,D/2)],m('#e2dccb'));fan(w,0,H-.36,.4,o.get('fan',1))
    table(w,-.4,.55,0,(1.0,.42,.55),'#7a4e2c')
    if w.seen(2,-D/2,1):tube(w,-2.0,2.35,-D/2+.04,0,.9,on)
    if on>.05:w.spot((-.8,2.68,.5),(.12,-1,-.1),'#ffe6c0',1.55*on,8,76,shadow=True);w.lamp((-1.,2.2,-.6),'#fff0d8',.5*on,6)
    else:w.spot((2.2,3.0,-3.2),(-.42,-.6,.85),'#6f8cff',1.5,9,50,shadow=True);w.lamp((1.2,1.6,-1.7),'#5a78e8',.7,4)
    a=MOODS['ghar'];b=MOODS['andhera'];w.env.update(a if on>.3 else dict(b,ambU='#3a468a',ambD='#241f48',fogD=0))
def s_rasoi(w,o):
    """kitchen 3.6 x 3.0. slab along the back wall, stove at x=0 (flame 0/1), cylinder right, gas smoke 0..1"""
    g=w.g;m=w.m;r=w.r;on=float(o.get('light',1));W,D,H=3.6,3.0,2.7;pc=o.get('paint') or r.choice(['#e0c78a','#a9c9b8','#d9a98c','#b8c4dc']);wl=m(pc);tl=m('#f1ede2','#d5cdb8','tiles',4.2)
    g.quad([(-W/2,0,D/2),(W/2,0,D/2),(W/2,0,-D/2),(-W/2,0,-D/2)],m('#a8927c','#94806a','tiles',2.2),uv=[(-W/2,D/2),(W/2,D/2),(W/2,-D/2),(-W/2,-D/2)])
    if w.seen(2,-D/2,1):
        w.wall((-W/2,-D/2),(W/2,-D/2),H,wl);g.quad([(-W/2,.86,-D/2+.01),(W/2,.86,-D/2+.01),(W/2,1.50,-D/2+.01),(-W/2,1.50,-D/2+.01)],tl,uv=[(-W/2,0),(W/2,0),(W/2,.64),(-W/2,.64)]);window(w,-.95,1.85,-D/2+.04,0,.85,.62,None);g.box((0,.83,-D/2+.31),(W,.06,.62),m('#3a3f3c',spec=.2),b=.01)
        for i in range(4):g.box((-W/2+.45+.9*i,.42,-D/2+.30),(.86,.76,.56),m('#8a5a3a','#744a2e','wood',2),b=.01);g.box((-W/2+.45+.9*i+.3,.62,-D/2+.59),(.02,.16,.02),m('#d9dde4',spec=.5))
        g.box((.75,1.85,-D/2+.15),(1.5,.03,.28),m('#6b4a30'))
        for i in range(6):c=['#d8342f','#2a5fd0','#f0b429','#1f8a70','#c9ced8','#e8661b'][i];g.lathe((.15+.24*i,1.865,-D/2+.15),[(.001,0),(.075,.0),(.078,.17),(.080,.175),(.080,.205),(.001,.21)],m(c,spec=.2),14)
        g.box((.0,.90,-D/2+.32),(.66,.08,.36),m('#b9bfca',spec=.4),b=.015)
        for sd in(-1,1):
            g.cyl((sd*.17,.94,-D/2+.32),(sd*.17,.965,-D/2+.32),.07,m('#23252c'),14);g.cyl((sd*.17,.90,-D/2+.505),(sd*.17,.90,-D/2+.53),.024,m('#23252c'),10)
            if o.get('flame'):[flame(w,V(sd*.17+math.cos(a)*.055,.965,-D/2+.32+math.sin(a)*.055),.026,True) for a in np.linspace(0,5.5,8)]
        if o.get('pot',1):g.lathe((-.17,.975,-D/2+.32),[(.001,0),(.10,.0),(.125,.03),(.125,.13),(.135,.135),(.115,.13),(.11,.02)],m('#c9ced8',spec=.5),18)
        g.box((-1.15,.865,-D/2+.33),(.55,.03,.40),m('#aeb6c2',spec=.4));g.tube([(-1.15,.86,-D/2+.09),(-1.15,1.12,-D/2+.09),(-1.15,1.14,-D/2+.24),(-1.15,1.05,-D/2+.28)],.014,m('#c9ced8',spec=.6),8)
    if w.seen(0,-W/2,1):w.wall((-W/2,D/2),(-W/2,-D/2),H,wl);g.box((-W/2+.36,.85,.75),(.66,1.70,.66),m(o.get('fridge','#b3303a'),spec=.25),b=.03);g.box((-W/2+.70,1.12,.98),(.02,.30,.03),m('#d9dde4',spec=.5))
    if w.seen(0,W/2,-1):w.wall((W/2,-D/2),(W/2,D/2),H,wl,holes=[(1.6,2.5,0,2.13)]);g.box((W/2-.03,1.25,-.15),(.03,.15,.11),m('#f4f1ea'),b=.005);g.box((W/2-.05,1.25+(.02 if on>.3 else -.02),-.15),(.02,.05,.03),m('#ffffff'))
    if w.seen(2,D/2,-1):w.wall((W/2,D/2),(-W/2,D/2),H,wl)
    if w.seen(1,H,-1):g.quad([(-W/2,H,-D/2),(W/2,H,-D/2),(W/2,H,D/2),(-W/2,H,D/2)],m('#ddd6c4'))
    cylinder(w,1.35,-D/2+.85);g.tube([(1.35,.62,-D/2+.85),(1.05,.50,-D/2+.80),(.80,.72,-D/2+.66),(.40,.90,-D/2+.40)],.012,m('#f29c1f'),7)
    gs=float(o.get('gas',0))
    if gs>0:
        for i in range(10):
            a=w.t*.35+i*1.7;p=V(1.2-1.9*((i*.37+w.t*.05)%1),.25+.25*math.sin(a)+.7*gs*((i*.21)%1),-D/2+.9+.9*((i*.53)%1));q=np.linspace(0,2*math.pi,13);k=np.linspace(0,1,4);P=np.array([[p+V(math.cos(z)*.42*u*1.5,.10*math.sin(z)*u*2,math.sin(z)*.30*u) for z in q] for u in k]);g.veil(P,'#d6e07a',np.repeat((.17*gs*(1-k**2))[:,None],13,1))
    if on>.05:w.spot((.2,2.62,.2),(0,-1,-.12),'#ffe6c0',1.6*on,6.5,76,shadow=True);w.lamp((0,2.1,.2),'#fff0d8',.45*on,5);w.g.halo((.2,2.55,.2),.3,'#ffe6c0',.7*on)
    else:w.spot((-1.0,2.9,-2.6),(.05,-.55,.85),'#6f8cff',1.6,7,46,shadow=True);w.lamp((-.9,1.7,-1.2),'#5a78e8',.8,3.6)
    w.env.update(MOODS['ghar'] if on>.3 else dict(MOODS['andhera'],ambU='#3a468a',ambD='#241f48',fogD=0))
def s_gali(w,o):
    """lane along z (width 4), shops both sides, z from -26 to 8. tod raat/din/shaam, shift = metres driven, wet, open_shop x index"""
    g=w.g;m=w.m;tod=o.get('tod','raat');day=tod in('din','shaam');sh=float(o.get('shift',0));r0=w.seed;road=m('#6a6572','#5b5664','worn',.5)
    g.quad([(-2.2,0,9),(2.2,0,9),(2.2,0,-34),(-2.2,0,-34)],road,uv=[(-2.2,9+sh),(2.2,9+sh),(2.2,-34+sh),(-2.2,-34+sh)])
    L=4.;k0=math.floor((sh-34)/L)
    for sd in(-1,1):
        for i in range(12):
            q=k0+i;z=q*L-sh+2;r=random.Random(r0*97+q*7+(sd+1)*3)
            if z>10.5 or z<-36:continue
            if w.eye is not None and w.eye[0]*sd>2.45:continue
            X=sd*2.45;pc=r.choice(WALLS);H=r.uniform(5.2,7.5);wl=m(tuple(c*.92 for c in hexc(pc)),tuple(c*.78 for c in hexc(pc)),'worn',.7);a,b=((X,z+L/2),(X,z-L/2)) if sd<0 else ((X,z-L/2),(X,z+L/2));w.wall(a,b,H,wl,holes=[(.5,3.5,0,2.35)],uv=1);g.box((X-sd*.18,.09,z),(.36,.18,L-.04),m('#8a8078'))
            op=(q+(sd>0))%5==(int(o.get('open_shop',2))) ;f=-sd*math.pi/2
            if op:
                g.box((X+sd*.9,1.2,z),(.05,2.4,3.0),m('#ffd48a',emis=.9,kind='flat'));[g.box((X+sd*.75,.75+.5*j,z),(.22,.04,2.8),m('#7a4a2c')) for j in range(4)];[g.box((X+sd*.72,.86+.5*(j//7),z-1.2+.4*(j%7)),(.12,.20,.16),m(r.choice(BR))) for j in range(21)];g.box((X-sd*.05,.45,z),(.5,.9,2.6),m('#b9743c','#9a5e2e','wood',2))
                w.lamp((X-sd*.4,1.7,z),'#ffc878',1.7,5.5);g.halo((X+sd*.3,1.8,z),1.0,'#ffc878',.35)
            else:sc=r.choice(['#6f7f94','#8a5a4a','#4f7a6a','#7a6a8c']);g.quad([(X+sd*.05,.0,z+1.5),(X+sd*.05,0,z-1.5),(X+sd*.05,2.35,z-1.5),(X+sd*.05,2.35,z+1.5)],m(sc,tuple(c*.68 for c in hexc(sc)),'shutter',7),uv=[(0,0),(3,0),(3,2.35),(0,2.35)])
            n=SHOPS[(q*5+(sd>0)*3)%len(SHOPS)];bg,fg=r.choice([('#f2c62a','#8c1414'),('#1f4a8c','#ffffff'),('#c8261e','#fff2c0'),('#1f7a4a','#ffffff'),('#f4f0e2','#1f2a4d')]);w.board('sb'+n+bg,n,(X-sd*.10,2.70,z),(3.1,.58),f,bg,fg,emis=.35 if op else 0,px=512)
            for j in(-1,1):window(w,X-sd*.02,4.2,z+j*.95,f,.8,1.0,None,lit='#ffcf7a' if r.random()<.35 and not day else ('#31406e' if not day else '#7f9ab8'))
            if r.random()<.55:
                g.box((X-sd*.42,3.45,z),(.85,.10,3.0),wl);[g.cyl((X-sd*.82,3.5,z-1.4+.35*j),(X-sd*.82,4.15,z-1.4+.35*j),.014,m('#2b3040'),6) for j in range(9)];g.box((X-sd*.82,4.17,z),(.04,.04,3.0),m('#2b3040'))
            if r.random()<.4:g.cyl((X-sd*.32,0,z+1.7),(X-sd*.32,H*.9,z+1.7),.035,m('#59606e'),8)
            if q%3==0 and sd>0:
                g.tube([(X-.35,0,z-1.9),(X-.35,4.4,z-1.9),(X-.9,4.7,z-1.9)],[.05,.04,.03],m('#4a5060'),8);g.box((X-1.05,4.66,z-1.9),(.42,.10,.18),m('#ffe2a8',emis=0 if day else 1.5))
                if not day:g.halo((X-1.05,4.55,z-1.9),1.1,'#ffb860',.8);g.beam((X-1.05,4.6,z-1.9),(X-1.05,0,z-1.9),.12,1.9,'#ffb860',.15);w.spot((X-1.05,4.6,z-1.9),(-.04,-1,0),'#ffb264',2.5,8.5,58,shadow=(abs(z-1.9+3)<6 and not any(l.get('shadow') for l in w.lights)))
    for i in range(4):y=4.9+.25*i;P=[V(-2.4,y,3-i*5),V(0,y-.5,1-i*5),V(2.4,y+.2,-1-i*5)];g.tube(P,.012,m('#14151d',line=False),5)
    if day:w.lights.append(dict(type='sun',dir=(-.35,-1,-.45) if tod=='din' else (-.8,-.55,-.3),color='#fff1d0' if tod=='din' else '#ffab6a',power=1.15,shadow=True))
    else:w.lights.append(dict(type='sun',dir=(.4,-1,-.5),color='#5a78e0',power=.55,shadow=not any(l.get('shadow') for l in w.lights)))
    w.env.update(MOODS[tod if tod in MOODS else 'raat'],shadowR=7.)
BR=['#e0457b','#d8342f','#f29c1f','#1f8a70','#2a5fd0','#7a3fb0','#f0b429']
def s_highway(w,o):
    """road along z, car lane at x=-1.6, railing at x=-3.6, hills right. shift = metres driven, km = milestone text, tod"""
    g=w.g;m=w.m;tod=o.get('tod','raat');day=tod in('din','shaam');sh=float(o.get('shift',0));Z0,Z1=14,-70;g.quad([(-3.4,0,Z0),(3.6,0,Z0),(3.6,0,Z1),(-3.4,0,Z1)],m('#4b4f66','#424559','worn',.35),uv=[(-3.4,Z0+sh),(3.6,Z0+sh),(3.6,Z1+sh),(-3.4,Z1+sh)])
    gr=m('#2f4a3a' if not day else '#7d9a4a','#27402f' if not day else '#6b8a3c','blotch',.6);g.quad([(-40,-.06,Z0),(-3.4,-.02,Z0),(-3.4,-.02,Z1),(-40,-.06,Z1)],gr,uv=[(-40,Z0+sh),(-3.4,Z0+sh),(-3.4,Z1+sh),(-40,Z1+sh)]);g.quad([(3.6,-.02,Z0),(40,-.06,Z0),(40,-.06,Z1),(3.6,-.02,Z1)],gr,uv=[(3.6,Z0+sh),(40,Z0+sh),(40,Z1+sh),(3.6,Z1+sh)]);wh=m('#f1efe4',line=False)
    for x in(-3.15,3.35):g.quad([(x-.07,.008,Z0),(x+.07,.008,Z0),(x+.07,.008,Z1),(x-.07,.008,Z1)],wh)
    for i in range(12):
        z=-((sh*-1+i*7)%84)+Z0
        g.quad([(.03,.008,z+1.4),(.17,.008,z+1.4),(.17,.008,z-1.4),(.03,.008,z-1.4)],wh)
    rl=m('#aab4c8',spec=.3)
    for y in(.42,.66):g.box((-3.75,y,-28),(.05,.13,84),rl)
    for i in range(28):z=Z0-((i*3-sh)%84);g.box((-3.80,.36,z),(.09,.72,.10),rl) if z>-45 else None
    for i in range(26):
        z=Z0-((i*3.3-sh)%84);q=i;r=random.Random(w.seed*31+q);sd=-1 if i%2 else 1;tree(w,sd*r.uniform(6.2,13)+(-.5 if sd<0 else 1.5),z,r.uniform(3.4,6.),w.seed*31+q,'#1d4438' if not day else '#4f8a3a',r.uniform(.9,1.5))
    for i,(x,h) in enumerate(((-26,9),(-8,13),(14,11),(30,15))):P=np.array([[V(x+c*16*math.cos(a),h*(1-c**1.6)-.5,-74+c*8*math.sin(a)) for a in np.linspace(0,2*math.pi,14)] for c in(0,.35,.7,1)]);g.grid(P,m('#142050' if not day else '#7f9fb8',line=False))
    if o.get('km'):
        z=float(o.get('kmz',-1.5));
        with Obj(w,-3.25,z,.35) as q:q.box((0,.32,0),(.36,.64,.14),m('#f4f1e6'),b=.02);q.box((0,.72,0),(.36,.20,.14),m('#f0b52a'),b=.03);w.board('km'+str(o['km']),str(o['km']),(0,.34,.076),(.32,.30),0,'#f4f1e6','#1a1a22',px=200,depth=.01);w.board('kmt','KM',(0,.71,.076),(.26,.13),0,'#f0b52a','#1a1a22',px=128,depth=.01)
    if day:w.lights.append(dict(type='sun',dir=(-.4,-1,-.4) if tod=='din' else (-.8,-.5,-.3),color='#fff1d0' if tod=='din' else '#ffab6a',power=1.2,shadow=True))
    else:w.lights.append(dict(type='sun',dir=(.45,-1,-.4),color='#6f8cf0',power=.95,shadow=True))
    w.env.update(MOODS[tod],shadowR=7.,moon=0 if day else .045,moonDir=(.35,.32,-1))
def s_atm(w,o):
    """ATM cabin 2.6 x 2.4 (machine on the back wall, glass door front +z, open 0..1) + street outside"""
    g=w.g;m=w.m;W,D,H=2.6,2.4,2.6;on=float(o.get('light',1));wl=m('#dfe6ee');bl=m('#1f4a9c');g.quad([(-W/2,0,D/2),(W/2,0,D/2),(W/2,0,-D/2),(-W/2,0,-D/2)],m('#c9c4ba','#b5afa3','tiles',2.4),uv=[(-1.3,1.2),(1.3,1.2),(1.3,-1.2),(-1.3,-1.2)])
    if w.seen(2,-D/2,1):
        w.wall((-W/2,-D/2),(W/2,-D/2),H,wl);g.box((0,.80,-D/2+.28),(.86,1.60,.55),m('#dfe3ea'),b=.03);g.box((0,1.36,-D/2+.57),(.60,.42,.03),m('#23262f'));w.board('atms'+str(o.get('screen','')),o.get('screen','APNA PIN\nDAALIYE'),(0,1.36,-D/2+.595),(.52,.34),0,'#0f3f8c','#ffffff',emis=.9,px=300,depth=.01);g.box((0,1.02,-D/2+.64),(.62,.03,.20),m('#aeb6c2',spec=.3));[g.box((-.14+.07*(i%4),1.045,-D/2+.59+.05*(i//4)),(.05,.02,.035),m('#f4f4f0')) for i in range(12)];g.box((.30,1.10,-D/2+.565),(.14,.05,.03),m('#1fd07a',emis=1.));g.box((0,.80,-D/2+.565),(.40,.06,.03),m('#15161b'));w.board('atmt','ATM',(0,2.15,-D/2+.04),(1.1,.40),0,'#1f4a9c','#ffffff',emis=.6,px=256)
    for sd in(-1,1):
        if w.seen(0,sd*W/2,-sd):w.wall(*(((-W/2,D/2),(-W/2,-D/2)) if sd<0 else ((W/2,-D/2),(W/2,D/2))),H,wl);w.board('atmn%d'%sd,o.get('notice','PIN KISI KO\nNA BATAYEIN'),(sd*(W/2-.02),1.55,-.2),(.72,.50),-sd*math.pi/2,'#fff6d8','#b3261e',px=300,depth=.02)
    if w.seen(1,H,-1):g.quad([(-W/2,H,-D/2),(W/2,H,-D/2),(W/2,H,D/2),(-W/2,H,D/2)],m('#eef0f2'));g.box((0,H-.03,0),(1.3,.04,.3),m('#ffffff',emis=1.4*on,kind='flat'));g.ball((W/2-.22,H-.16,D/2-.25),(.07,.07,.07),m('#15161b',spec=.5))
    op=float(o.get('open',0));f=m('#59606e')
    for x in(-W/2,-.45,.45,W/2):g.box((x,H/2,D/2),(.06,H,.06),f)
    g.box((0,2.25,D/2),(W,.06,.06),f)
    if w.eye is None or w.eye[2]>D/2:w.board('atmb','ATM  24 GHANTE',(0,2.62,D/2+.05),(2.7,.55),0,'#1f4a9c','#ffffff',emis=.8,px=512)
    for a,b in((-W/2,-.45),(.45,W/2)):g.veil(np.array([[(a,0,D/2),(b,0,D/2)],[(a,2.25,D/2),(b,2.25,D/2)]]),'#bcd6ff',.12)
    Q=ry(-op*1.4);h=V(-.45,0,D/2);P=[Q@V(0,0,0)+h,Q@V(.9,0,0)+h];g.veil(np.array([[P[0],P[1]],[P[0]+(0,2.2,0),P[1]+(0,2.2,0)]]),'#d5e6ff',.16);g.box(Q@V(.45,1.1,0)+h,(.9,.05,.03),f,Q);g.box(Q@V(.82,1.05,.04)+h,(.03,.4,.03),m('#d9dde4',spec=.5),Q)
    g.quad([(-14,-.02,16),(14,-.02,16),(14,-.02,D/2),(-14,-.02,D/2)],m('#565266','#4a465a','worn',.5),uv=[(-14,16),(14,16),(14,1),(-14,1)])
    if w.eye is None or w.eye[2]<8:
        for i in range(6):r=random.Random(w.seed+i);x=-12+i*4.6;H2=r.uniform(4,7);pc=r.choice(WALLS);g.box((x,H2/2,12),(4.4,H2,2),m(tuple(c*.8 for c in hexc(pc)),tuple(c*.66 for c in hexc(pc)),'worn',.7));g.box((x,1.2,10.98),(2.8,2.3,.04),m('#6f7f94','#4d5a6c','shutter',7),uvs=1.)
    if w.eye is not None and w.eye[2]>D/2:g.box((-4.2,2.2,.0),(5.6,4.4,2.2),m('#a88f86','#8f786f','worn',.7));g.box((4.2,2.2,.0),(5.6,4.4,2.2),m('#8f9aa8','#7a8492','worn',.7));g.box((0,3.6,-.1),(2.9,1.6,2.2),m('#a88f86'))
    g.tube([(3.6,0,5),(3.6,4.4,5),(3.0,4.7,5)],[.05,.04,.03],m('#4a5060'),8);g.box((2.85,4.66,5),(.42,.10,.18),m('#ffe2a8',emis=1.5));g.halo((2.85,4.55,5),1.,'#ffb860',.8);w.spot((2.85,4.6,5),(-.04,-1,0),'#ffb264',2.2,8,55)
    w.spot((0,H-.08,.1),(0,-1,.05),'#eaf3ff',1.7*on,6,76,shadow=True);w.lamp((0,2,.2),'#eaf3ff',.4*on,4);w.env.update(MOODS['raat'],ambU='#6a7298',ambD='#453f5c')
def s_platform(w,o):
    """railway platform: edge at x=0, platform to the right (x 0..6, floor 0), track left. train=1 shows a train at x=-1.7, shift moves it, station = name"""
    g=w.g;m=w.m;tod=o.get('tod','raat');day=tod in('din','shaam');g.quad([(0,0,14),(7,0,14),(7,0,-50),(0,0,-50)],m('#8d857c','#7b736a','tiles',.8),uv=[(0,14),(7,14),(7,-50),(0,-50)]);g.quad([(.05,.006,14),(.45,.006,14),(.45,.006,-50),(.05,.006,-50)],m('#f0b52a',line=False));g.box((-.02,-.5,-18),(.06,1.0,64),m('#6b6660','#8d877f','bricks',2))
    g.quad([(-9,-1.0,14),(0,-1.0,14),(0,-1.0,-50),(-9,-1.0,-50)],m('#4d4540','#5f554e','blotch',2.2),uv=[(-9,14),(0,14),(0,-50),(-9,-50)])
    for x in(-2.45,-1.0):g.box((x,-.88,-18),(.07,.14,64),m('#aeb6c8',spec=.6))
    for i in range(40):z=13-i*.9;g.box((-1.72,-.97,z),(2.3,.08,.24),m('#57483c')) if z>-24 else None
    for i in range(5):
        z=6-i*8;g.cyl((3.6,0,z),(3.6,3.6,z),.11,m('#3f6b8a'),12);g.box((3.6,3.68,z),(5.2,.12,.16),m('#3f6b8a'))
        if i%2==0:tube(w,3.0,3.5,z-2,math.pi/2,1.2,0 if day else 1,'#fff0d0');(w.spot((3.0,3.45,z-2),(-.12,-1,0),'#ffdca0',1.9,7,62,shadow=i==0) if not day else None)
    g.box((3.6,3.82,-14),(5.6,.10,46),m('#6f7f94','#59677a','stripes',2));st=o.get('station','RAMPUR JN')
    with Obj(w,5.6,-3,-.9) as q:[q.cyl((sd*.9,0,0),(sd*.9,2.2,0),.05,m('#3a3f4c'),8) for sd in(-1,1)];w.board('stn'+st,st,(0,1.85,.02),(2.2,.70),0,'#f2c62a','#15151c',px=512)
    for z in(-1.0,-9):
        with Obj(w,5.2,z,-math.pi/2) as q:q.box((0,.42,0),(1.6,.06,.44),m('#7a4a2c','#5f3820','wood',2));q.box((0,.74,-.20),(1.6,.36,.05),m('#7a4a2c','#5f3820','wood',2));[q.box((sd*.65,.20,0),(.08,.40,.40),m('#59606e')) for sd in(-1,1)]
    if o.get('train',1):
        sh=float(o.get('shift',0));L=11.;c=o.get('train_color','#1f4a9c')
        for i in range(-1,4):
            z=((i*L-sh)%(5*L))-3.4*L
            with Obj(w,-1.72,z) as q:
                q.box((0,.75,0),(2.6,2.5,L-.5),m(c),b=.05);q.box((0,2.08,0),(2.3,.24,L-.6),m('#c9ced8'),b=.08);q.box((1.31,.98,0),(.02,.30,L-.6),m('#8fc0e8'))
                for j in range(7):q.box((1.315,1.05,-3.6+1.2*j),(.03,.55,.70),m('#ffd98a' if not day else '#2b3a55',emis=.9 if not day else 0),b=.0);[q.box((1.34,.88+.16*k,-3.6+1.2*j),(.02,.025,.72),m('#d5dbe6')) for k in range(3)]
                for zz in(-4.65,4.65):q.box((1.31,.95,zz),(.05,2.0,.86),m('#2b2320' if not o.get('doorlight',1) else '#ffcf8a',emis=.5,kind='flat'));[q.cyl((1.37,.4,zz+e*.50),(1.37,1.7,zz+e*.50),.02,m('#f0e6c8'),8) for e in(-1,1)]
                for zz in(-3.6,3.6):[_wheel(q,w,sd*.72,-.55,zz+e,.36,sh/.36,.12) for sd in(1,) for e in(-.7,.7)]
    if day:w.lights.append(dict(type='sun',dir=(.5,-1,-.4),color='#fff1d0' if tod=='din' else '#ffab6a',power=1.1,shadow=True))
    else:w.lights.append(dict(type='sun',dir=(.45,-1,-.4),color='#5a78e0',power=.5))
    w.env.update(MOODS[tod],fogD=.045 if not day else .012)
def s_chhat(w,o):
    """rooftop 8 x 7: parapet, water tank at (2.6,-2.2), clothesline, stair room at (-2.9,-2.4), skyline. tod"""
    g=w.g;m=w.m;tod=o.get('tod','raat');day=tod in('din','shaam');W,D=8.,7.;g.quad([(-W/2,0,D/2),(W/2,0,D/2),(W/2,0,-D/2),(-W/2,0,-D/2)],m('#a08a78','#8c7766','worn',.8),uv=[(-4,3.5),(4,3.5),(4,-3.5),(-4,-3.5)]);wl=m('#c99a7a','#b58768','worn',1.)
    for a in((0,-D/2,W,.18),(0,D/2,W,.18),(-W/2,0,.18,D),(W/2,0,.18,D)):
        if (a[1] and w.seen(2,a[1],-np.sign(a[1]))) or (a[0] and w.seen(0,a[0],-np.sign(a[0]))):g.box((a[0],.50,a[1]),(a[2],1.0,a[3]),wl);g.box((a[0],1.03,a[1]),(a[2]+.08,.07,a[3]+.08),m('#e2c8a8'))
    [g.cyl((2.6+dx,0,-2.2+dz),(2.6+dx,.9,-2.2+dz),.06,m('#59606e'),8) for dx in(-.5,.5) for dz in(-.5,.5)];g.lathe((2.6,.9,-2.2),[(.001,0),(.72,0),(.74,.1),(.74,.95),(.60,1.12),(.22,1.20),(.22,1.28),(.001,1.30)],m('#1c1f28',spec=.15),24)
    g.box((-2.9,1.15,-2.5),(1.9,2.3,1.6),wl);g.box((-2.9,2.34,-2.5),(2.1,.12,1.8),m('#e2c8a8'));door(w,-2.7,-1.68,0,o.get('door',0),'#4f7a6a',W=.8,H=1.9)
    P=np.linspace(0,1,9);A,B_=V(-1.7,1.95,-1.6),V(2.1,1.95,1.2);g.tube([A*(1-t)+B_*t-V(0,.25*math.sin(t*math.pi),0) for t in P],.008,m('#e8e4d8'),5)
    for i,t in enumerate((.25,.45,.66)):
        q=A*(1-t)+B_*t-V(0,.25*math.sin(t*math.pi),0);d=nrm(B_-A);G=np.array([[q+d*u*.34+V(0,-v,0)+V(-d[2],0,d[0])*.09*math.sin(w.t*1.6+v*3+i+u*2)*v for u in np.linspace(-1,1,7)] for v in np.linspace(0,.85,6)]);g.grid(G,m(BR[(i*2+w.seed)%7],'#fff2d0',['bands','dots','flower'][i],6))
    for i in range(34):
        r=random.Random(w.seed*13+i);a=i/34*2*math.pi;R=r.uniform(16,30);h=r.uniform(3,10);x,z=math.sin(a)*R,math.cos(a)*R;c=m('#26336a' if not day else r.choice(WALLS));g.box((x,h/2-7,z),(4.5,h,4.5),c,ry(a))
        if not day:[g.box((x-math.sin(a)*2.3+math.cos(a)*q,h-7.8-.9*(j%3),z-math.cos(a)*2.3-math.sin(a)*q),(.5,.5,.05),m('#ffcf7a',emis=1.2,kind='flat',line=False),ry(a)) for j,q in enumerate((-1.2,0,1.2,.6)) if r.random()<.55]
    if day:w.lights.append(dict(type='sun',dir=(-.4,-1,-.4) if tod=='din' else (-.8,-.5,-.3),color='#fff1d0' if tod=='din' else '#ffab6a',power=1.2,shadow=True))
    else:w.lights.append(dict(type='sun',dir=(.5,-1,-.55),color='#7f98ff',power=1.05,shadow=True));g.ball((-1.98,2.1,-1.72),.07,m('#ffe2a8',emis=1.5));g.halo((-1.98,2.1,-1.66),.5,'#ffc070',.9);w.lamp((-1.9,2.0,-1.3),'#ffc070',1.4,5)
    w.env.update(MOODS[tod],shadowR=6.,moon=0 if day else .06,moonDir=(-.35,.42,-1),fogD=.010 if not day else .004)
def s_khali(w,o):
    """empty studio floor (own props only). tod"""
    g=w.g;m=w.m;g.quad([(-12,0,12),(12,0,12),(12,0,-14),(-12,0,-14)],m(o.get('floor','#5b5f86')));w.lights.append(dict(type='sun',dir=(.45,-1,-.6),color='#ffe2b8',power=1.1,shadow=True));w.env.update(MOODS[o.get('tod','raat')],shadowR=5.)
SETS=dict(lift=s_lift,ghar=s_ghar,rasoi=s_rasoi,gali=s_gali,highway=s_highway,atm=s_atm,platform=s_platform,chhat=s_chhat,khali=s_khali)
