#!/usr/bin/env python3
"""Desi 3D toon reels: story.py -> finished MP4.
  make.py new W                      copy the example story into folder W
  make.py listen AUDIO               print what is said in the audio (needs internet once, for the speech model)
  make.py voice W AUDIO              fit AUDIO (one file, all speakers) to W/script.txt -> W/work/voice.json
  make.py tts W                      no audio? make a simple free Hindi voice from W/script.txt
  make.py cast W | check W | sheet W [shots] [--at 0.5] | sound W | render W [--budget 540] | final W"""
import sys,os,math,json,re,random,subprocess,hashlib,time,importlib.util,glob,wave
import numpy as np,cv2
from render import *
from people import *
import world as WD
FF=['ffmpeg','-v','error','-y'];SR=48000
def die(x):raise SystemExit('ERROR: '+x)
def rd(p,sr=SR,ch=1):
    r=subprocess.run(['ffmpeg','-v','error','-i',p,'-ac',str(ch),'-ar',str(sr),'-f','f32le','-'],capture_output=True)
    if r.returncode or not r.stdout:die('cannot read audio '+p)
    return np.frombuffer(r.stdout,'f4').reshape(-1,ch).T.copy() if ch>1 else np.frombuffer(r.stdout,'f4').copy()
# ------------------------------------------------------------------ script + voice
def script(W):
    """script.txt: one spoken line per row, 'Name: words'. Rows starting with # are ignored"""
    p=os.path.join(W,'script.txt')
    if not os.path.exists(p):die('script.txt is missing in '+W)
    L_=[]
    for r in open(p,encoding='utf-8'):
        r=r.strip()
        if not r or r[0]=='#':continue
        a=re.match(r'^([^:：]{1,24})[:：]\s*(.+)$',r)
        if not a:die(f'script.txt: this row needs "Name: words" -> {r}')
        q=a[2];sp=None;z=re.match(r'^(.*?)\s*\|\s*(.+)$',q)   # "caption text | text for the voice"
        if z:q,sp=z[1],z[2]
        L_.append(dict(who=a[1].strip(),text=q.strip('“”" '),say=(sp or q).strip('“”" ')))
    return L_
def syl(t):
    n=len(re.findall(r'[aeiouAEIOU]+',t))+len(re.findall(r'[\u0904-\u0914\u093e-\u094c]',t))+.55*len(re.findall(r'[\u0915-\u0939]',t))+2.2*len(re.findall(r'\d',t));return max(1.,n)
def align(x,L_,sr=16000):
    """find where every script line is spoken: silences + expected length (no internet, any language)"""
    h=160;n=len(x)//h;e=np.sqrt((x[:n*h].reshape(n,h)**2).mean(1)+1e-12);e=np.convolve(e,np.ones(3)/3,'same');th=max(np.percentile(e,12)*2.4,e.max()*.016);on=e>th
    q=np.flatnonzero(np.diff(np.concatenate([[0],on.astype(int),[0]])));S=[[a,b] for a,b in zip(q[::2],q[1::2]) if b-a>=3];R=[]
    for s in S:
        if R and s[0]-R[-1][1]<9:R[-1][1]=s[1]
        else:R.append(s)
    if len(R)<len(L_):
        R=[]
        for s in S:
            if R and s[0]-R[-1][1]<4:R[-1][1]=s[1]
            else:R.append(s)
    if len(R)<len(L_):die(f'{len(L_)} script lines but only {len(R)} spoken pieces in the audio. Check that script.txt matches the voice, or join short lines.')
    dur=np.array([b-a for a,b in R],'f8');cum=np.concatenate([[0],np.cumsum(dur)]);w=np.array([syl(l['say'])+1. for l in L_]);w=w/w.sum()*cum[-1];N,M=len(L_),len(R);C_=np.full((N+1,M+1),1e18);B=np.zeros((N+1,M+1),int);C_[0,0]=0
    gap=[0]+[(R[i][0]-R[i-1][1]) for i in range(1,M)]+[0]
    for i in range(1,N+1):
        for j in range(i,M-(N-i)+1):
            for k in range(max(i-1,j-14),j):
                if C_[i-1,k]>1e17:continue
                d=cum[j]-cum[k];c=C_[i-1,k]+(d-w[i-1])**2/(w[i-1]+12)-min(gap[k],70)*.55*(k>0)+sum(max(0,gap[z]-45)*.8 for z in range(k+1,j))
                if c<C_[i,j]:C_[i,j]=c;B[i,j]=k
    j=M;O=[]
    for i in range(N,0,-1):k=B[i,j];O.append((R[k][0]*h/sr,R[j-1][1]*h/sr,[(a*h/sr,b*h/sr) for a,b in R[k:j]]));j=k
    return O[::-1]
def words(t,segs):
    w=t.split();z=np.array([syl(q)+.6 for q in w]);z=np.concatenate([[0],np.cumsum(z)/z.sum()]);L_=np.array([b-a for a,b in segs]);cu=np.concatenate([[0],np.cumsum(L_)])
    def at(u):
        u*=cu[-1];i=min(len(segs)-1,int(np.searchsorted(cu,u,'right')-1));return segs[i][0]+u-cu[i]
    return [[q,round(at(a),3),round(at(b-1e-6),3)] for q,a,b in zip(w,z,z[1:])]
def save_voice(W,x,L_,O):
    os.makedirs(W+'/work',exist_ok=True);out=[]
    for i,(l,(a,b,s)) in enumerate(zip(L_,O)):out.append(dict(id=i+1,who=l['who'],text=l['text'],start=round(a,3),end=round(b,3),words=words(l['text'],s)))
    json.dump(dict(duration=len(x)/16000,lines=out),open(W+'/work/voice.json','w'),ensure_ascii=False,indent=0)
    for l in out:print(f"L{l['id']:<3d}{l['start']:7.2f} - {l['end']:6.2f}  {l['who']}: {l['text']}")
    d=[(l['end']-l['start'])/syl(l['text']) for l in out];m=float(np.median(d))
    for l,q in zip(out,d):
        if q>m*2.6 or q<m*.38:print(f"NOTE: L{l['id']} looks too {'long' if q>m else 'short'} for its words. Listen to it, or check that script.txt has the same words as the audio.")
def cmd_voice(W,audio):
    x=rd(audio,16000);os.makedirs(W+'/work',exist_ok=True);subprocess.run([*FF,'-i',audio,'-ac','1','-ar',str(SR),W+'/work/voice.wav'],check=True);L_=script(W);save_voice(W,x,L_,align(x,L_))
def cmd_listen(audio):
    try:from faster_whisper import WhisperModel
    except ImportError:subprocess.run([sys.executable,'-m','pip','install','-q','--break-system-packages','faster-whisper']);from faster_whisper import WhisperModel
    m=WhisperModel('large-v3-turbo',device='cpu',compute_type='int8');x=rd(audio,16000);s,_=m.transcribe(x,language='hi',vad_filter=True,condition_on_previous_text=False)
    for q in s:print(f'{q.start:6.1f}-{q.end:6.1f}  {q.text.strip()}')
def cmd_tts(W):
    """free offline Hindi voice (Kokoro, Apache-2.0). VOICES in story.py: {'Name':('hf_alpha',pitch,speed)}"""
    subprocess.run([sys.executable,'-m','pip','install','-q','--break-system-packages','onnxruntime','phonemizer-fork','espeakng-loader'],capture_output=True)
    import onnxruntime as ort,espeakng_loader as el
    from phonemizer.backend.espeak.wrapper import EspeakWrapper as Es;Es.set_library(el.get_library_path());Es.set_data_path(el.get_data_path());from phonemizer import phonemize
    D=os.path.expanduser('~/.cache/kokoro-hi');os.makedirs(D,exist_ok=True);U='https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/'
    def get(f):
        p=D+'/'+f.replace('/','_')
        if not os.path.exists(p):subprocess.run(['curl','-sSfL','-o',p+'.t',U+f],check=True);os.replace(p+'.t',p)
        return p
    se=ort.InferenceSession(get('onnx/model_quantized.onnx'));vc=json.load(open(get('tokenizer.json')))['model']['vocab'];L_=script(W);m=load(W,False);VO=getattr(m,'VOICES',{});G=getattr(m,'TTS_GAP',{});X=[np.zeros(4000,'f4')];t=len(X[0])/24000;O=[]
    for i,l in enumerate(L_):
        sp=ROLES[m.CAST[l['who']]['role']] if l['who'] in m.CAST else dict(sex='m',age=35);v,pt,sd=VO.get(l['who'],(('hf_alpha' if i%2 else 'hf_beta') if sp['sex']=='f' else 'hm_omega',1.12 if sp['age']<14 else 1,1.08));ph=phonemize(l['say'],language='hi',with_stress=True,preserve_punctuation=True,strip=True).replace('ʲ','j').replace('r','ɾ');ids=[vc[c] for c in ph if c in vc][:508];sty=np.fromfile(get(f'voices/{v}.bin'),'f4').reshape(-1,1,256)[len(ids)]
        a=se.run(None,{se.get_inputs()[0].name:np.array([[0,*ids,0]],'i8'),'style':sty,'speed':np.array([sd/pt],'f4')})[0].ravel()
        if pt!=1:a=np.interp(np.arange(0,len(a)-1,pt),np.arange(len(a)),a).astype('f4')
        k=np.flatnonzero(np.abs(a)>.015*np.abs(a).max());a=a[max(0,k[0]-400):k[-1]+900];a=a/max(np.sqrt((a[np.abs(a)>.02]**2).mean()),1e-4)*.11;X.append(a);O.append((t+.015,t+len(a)/24000-.03,[(t+.015,t+len(a)/24000-.03)]));t+=len(a)/24000;g=G.get(i+1,.16);X.append(np.zeros(int(g*24000),'f4'));t+=int(g*24000)/24000
    x=np.clip(np.concatenate(X),-1,1);os.makedirs(W+'/work',exist_ok=True);subprocess.run([*FF,'-f','f32le','-ar','24000','-ac','1','-i','-','-ar',str(SR),W+'/work/voice.wav'],input=x.astype('f4').tobytes(),check=True);save_voice(W,rd(W+'/work/voice.wav',16000),L_,O)
# ------------------------------------------------------------------ story
def load(W,full=True):
    p=os.path.join(W,'story.py')
    if not os.path.exists(p):die('story.py is missing in '+W)
    s=importlib.util.spec_from_file_location('story',p);m=importlib.util.module_from_spec(s);m.math,m.np,m.V=math,np,V
    for k in dir(WD):
        if not k.startswith('_') and k not in m.__dict__:setattr(m,k,getattr(WD,k))
    s.loader.exec_module(m);m.W=W
    if not full:return m
    v=json.load(open(W+'/work/voice.json')) if os.path.exists(W+'/work/voice.json') else die('no voice yet: run "voice" or "tts" first');G=getattr(m,'PAUSE',{});ad=G.get(0,0.);m.L={};m.cuts=[];pv=0.
    for i,l in enumerate(v['lines']):
        nx=v['lines'][i+1]['start'] if i+1<len(v['lines']) else v['duration'];cut=(l['end']+nx)/2 if i+1<len(v['lines']) else v['duration'];m.cuts.append((pv,cut,pv+ad));q=dict(l,start=l['start']+ad,end=l['end']+ad,words=[[a,b+ad,c+ad] for a,b,c in l['words']]);m.L[l['id']]=q;pv=cut;ad+=G.get(l['id'],0.)
    if not v['lines']:die('no lines')
    def T(e):
        if isinstance(e,(int,float)):return float(e)
        a=re.match(r'^L(\d+)(e?)(?:w(\d+))?\s*([+-]\s*[\d.]+)?$',e.strip())
        if not a or int(a[1]) not in m.L:die(f'bad time "{e}" (use L3, L3e, L3w2, L3+0.4, L3e+0.2 or seconds)')
        l=m.L[int(a[1])];b=l['end'] if a[2] else l['start']
        if a[3]:b=l['words'][min(int(a[3]),len(l['words']))-1][1]
        return max(0,b+(float(a[4].replace(' ','')) if a[4] else 0))
    m.T=T;S=[dict(s,i=i+1) for i,s in enumerate(m.SHOTS)]
    for s in S:s['t0']=T(s['t']) if s['i']>1 else 0.
    end=T(getattr(m,'END',f"L{max(m.L)}e+0.8"))
    for a,b in zip(S,S[1:]):
        if b['t0']<=a['t0']+.05:die(f"shot {b['i']} starts at {b['t0']:.2f}, not after shot {a['i']} ({a['t0']:.2f})")
        a['T']=b['t0']-a['t0']
    S[-1]['T']=end-S[-1]['t0'];m.S=S;m.END_=end;m.FPS=getattr(m,'FPS',30);m.RATIO=getattr(m,'RATIO','9:16');m.people={k:Person(k,c) for k,c in m.CAST.items()}
    for h in getattr(m,'HUD',[]):
        h['t0']=T(h['t0']);h['t1']=T(h['t1']) if h.get('t1') is not None else end
        for k in('keys','mark'):
            if k in h:h[k]=[(T(q[0]),*q[1:]) for q in h[k]]
    a=rd(W+'/work/voice.wav',16000);hp=160;n=len(a)//hp;f=a[:n*hp].reshape(n,hp);m.env=np.sqrt((f**2).mean(1));m.env/=max(np.percentile(m.env[m.env>m.env.max()*.04],92),1e-5);sp=np.abs(np.fft.rfft(np.pad(f,((0,0),(0,352))),axis=1));m.bri=np.convolve(sp[:,58:112].sum(1)/(sp[:,8:32].sum(1)+1e-3),np.ones(5)/5,'same');return m
def mouth(m,who,t):
    for l in m.L.values():
        if l['who']==who and l['start']-.04<=t<=l['end']+.06:
            for a,b,o in m.cuts:
                if o<=t<o+b-a:
                    i=int((t-o+a)*100)
                    if i<len(m.env):e=float(m.env[max(0,i-2):i+3].mean());br=float(m.bri[min(i,len(m.bri)-1)]);return min(.20,.025+.19*max(0,e-.06)**.75)*(1 if e>.07 else .3),(.33+.10*min(1,br*2.2))*(1.03 if br>.35 else .92),1.
            return .0,.3,1.
    return 0.,.3,0.
def val(x,t,k,ease=True):
    """numbers may be animated: (a,b) runs from a to b over the shot; a function gets (seconds, 0..1)"""
    if callable(x):return x(t,k)
    if isinstance(x,tuple) and len(x)==2 and all(isinstance(q,(int,float)) for q in x):return lerp(x[0],x[1],float(sm(0,1,k)) if ease else k)
    return x
def pt(x,t,k):
    """a point, or (point, point) to move between"""
    if callable(x):return np.asarray(x(t,k),'f8')
    if isinstance(x,(tuple,list)) and len(x)==2 and np.ndim(x[0])==1:return lerp(np.asarray(x[0],'f8'),np.asarray(x[1],'f8'),float(sm(0,1,k)))
    return np.asarray(x,'f8')
def step(x,t):
    """timeline [(0,'stand'),(1.2,'point')] -> (previous, current, seconds since the change)"""
    if not isinstance(x,list):return x,x,t+9
    a=b=x[0][1];d=t+9
    for u,q in x:
        if t>=u and u>0:a,b,d=b,q,t-u
        elif u<=0:a=b=q
    return a,b,d
SIZE={'ecu':.30,'cu':.50,'mcu':.80,'ms':1.15,'mws':1.65,'ws':2.3,'ews':4.2}
class Movie:
    def __init__(s,m,H=None,ss=1.5):
        s.m=m;tall=m.RATIO=='9:16';b=H or getattr(m,'HEIGHT',1080);s.W,s.H=(b,b*16//9) if tall else (b*16//9,b);s.W-=s.W%2;s.H-=s.H%2;s.st=Stage(s.W,s.H,ss);s.tall=tall;s.tex=Tex();s.hudc={}
    def shot(s,t):
        for q in s.m.S:
            if t<q['t0']+q['T']-1e-6:return q
        return s.m.S[-1]
    def joints(s,q,t,k):
        """where everybody is"""
        m=s.m;C_=q.get('chars',{});P={};w0={}
        for n,c in C_.items():
            if n not in m.people:die(f"shot {q['i']}: '{n}' is not in CAST")
            p=m.people[n];a=np.asarray(c.get('pos',(0,0)),'f8');b=np.asarray(c.get('to',a),'f8');a=V(a[0],0,a[1]) if len(a)==2 else a;b=V(b[0],0,b[1]) if len(b)==2 else b
            u0,u1=c.get('move',(0,1));u=np.clip((k-u0)/max(u1-u0,1e-6),0,1);w0[n]=(lerp(a,b,u),a,b)
        for n,c in C_.items():
            p=m.people[n];ps,a,b=w0[n];f=c.get('face')
            def ang(f):
                if f is None:return math.atan2((b-a)[0],(b-a)[2]) if np.linalg.norm(b-a)>.05 else 0.
                if isinstance(f,str):d=w0[f][0]-ps if f in w0 else die(f"shot {q['i']}: face '{f}' is not in this shot");return math.atan2(d[0],d[2])
                if isinstance(f,(tuple,list)) and len(f)==2 and not isinstance(f,list):return math.radians(lerp(f[0],f[1],float(sm(0,1,k))))
                return math.radians(f)
            if isinstance(f,list):x,y,d=step(f,t);fa,fb=ang(x),ang(y);z=float(sm(0,.45,d));df=(fb-fa+math.pi)%(2*math.pi)-math.pi;fa=fa+df*z
            else:fa=ang(f)
            x,y,d=step(c.get('act','stand'),t);o=dict(c.get('opt',{}));A=act(y,d if d<8 else t,p.phase,k,o)
            if x!=y and d<.32:A=mixpose(act(x,t,p.phase,k,o),A,float(sm(0,.32,d)))
            for z,z2 in(('dy','dy'),('lean','lean'),('side','side'),('twist','twist'),('nod','hp'),('turn','hy'),('tilt','hr'),('dz','dz'),('dx','dx')):
                if z in c:A[z2]=A.get(z2,0)+val(c[z],t,k)
            P[n]=[p,c,A,ps,fa]
        J={n:solve(p,A,ps,fa) for n,(p,c,A,ps,fa) in P.items()}
        s.eye_=s.camera(q,t,k,J)[0]
        for n,(p,c,A,ps,fa) in P.items():
            def tg(x):
                if x is None:return None
                if isinstance(x,str):
                    if x=='cam':return s.eye_
                    if x in J:return J[x]['head']
                    die(f"shot {q['i']}: look '{x}' is not in this shot")
                return pt(x,t,k)
            lk=c.get('look')
            if isinstance(lk,list):x,y,d=step(lk,t);a,b=tg(x),tg(y);z=float(sm(0,.28,d));fw=J[n]['head']+ry(fa)@V(0,0,2);lk=lerp(fw if a is None else a,fw if b is None else b,z)
            else:lk=tg(lk)
            hd={}
            for h in('hl','hr'):
                x=c.get(h)
                if x is None:continue
                if isinstance(x,str):x=J[x]['neck']+V(0,.08,0)
                if isinstance(x,tuple) and len(x)==3 and np.ndim(x[0])>=1 and (x[1] is None or np.ndim(x[1])==1) and (x[2] is None or np.ndim(x[2])==1) and not np.isscalar(x[0]):hd[h]=(pt(x[0],t,k),x[1],x[2])
                else:hd[h]=pt(x,t,k)
            J[n]=solve(p,A,ps,fa,lk,**hd);P[n]+=[J[n]]
        return P,J
    def camera(s,q,t,k,J):
        c=q.get('cam',{});ez=float(sm(0,1,k)) if c.get('ease',True) else k;fov=val(c.get('fov',34),t,k)
        if 'eye' in c:e,a=pt(c['eye'],t,k),pt(c['at'],t,k) if not isinstance(c.get('at'),str) else J[c['at']]['head']
        else:
            on=c.get('on') or next(iter(J),None)
            if on is None:die(f"shot {q['i']}: cam needs eye and at (nobody in the shot)")
            on=[on] if isinstance(on,str) else list(on)
            for n in on:
                if n not in J:die(f"shot {q['i']}: cam on '{n}' is not in the shot")
            H=np.mean([J[n]['head'] for n in on],0);z=c.get('size','ms');ext=SIZE[z] if isinstance(z,str) else z;ext=ext*(1.32 if s.tall else 1);f=math.atan2(*(J[on[0]]['Rc'][:,2][[0,2]]));an=f+math.radians(val(c.get('angle',20),t,k))
            if len(on)>1 and 'yaw' not in c:pass
            if 'yaw' in c:an=math.radians(val(c['yaw'],t,k))
            d=ext/2/math.tan(math.radians(fov)/2);a=H-V(0,ext*((.075 if ext<1.2 else .13) if s.tall else (.10 if ext<1 else .16)),0)+V(0,c.get('up',0),0);el=math.radians(val(c.get('pitch',2),t,k));e=a+V(math.sin(an)*math.cos(el),math.sin(el),math.cos(an)*math.cos(el))*d;sd=c.get('side',0)
            if sd:r=V(math.cos(an),0,-math.sin(an));a=a+r*sd;e=e+r*sd
        d=nrm(a-e);r=nrm(np.cross(d,(0,1,0)));D=np.linalg.norm(a-e);mv=c.get('move');am=c.get('amount',1.)*D
        mv=[mv] if isinstance(mv,str) else (mv or [])
        for x in mv:
            if x=='in':e=e+d*.16*am*ez
            elif x=='out':e=e-d*.16*am*ez
            elif x in('left','right'):z=(-1 if x=='left' else 1)*.12*am*(ez-.5);e=e+r*z;a=a+r*z*.35
            elif x=='up':e=e+V(0,.12*am*(ez-.5),0)
            elif x=='down':e=e-V(0,.12*am*(ez-.5),0)
            elif x=='orbit':z=.35*c.get('amount',1.)*(ez-.5);v=e-a;e=a+ry(z)@v
        hh=c.get('hand',.35);sh=0.
        for u in(c.get('shake') if isinstance(c.get('shake'),(list,tuple)) else [c['shake']] if c.get('shake') is not None else []):sh+=math.exp(-max(0,t-u)*5)*(t>=u)
        T_=t+q['t0'];n=lambda f,p:math.sin(T_*f+p)+.5*math.sin(T_*f*2.17+p*2.3);z=.0035*hh*D;y=.028*sh*D
        e=e+r*(z*n(1.3,0)+y*math.sin(t*61))+V(0,z*n(1.7,2)+y*math.sin(t*73+1),0);a=a+r*(z*.8*n(1.1,4)+y*math.sin(t*67+2))+V(0,z*.8*n(1.5,1)+y*math.sin(t*59),0);return e,a,fov,val(c.get('roll',0),t,k)*math.pi/180+.02*sh*math.sin(t*50)
    def build(s,q,t):
        m=s.m;k=min(1,t/max(q['T'],1e-6));M=Mats();g=Geo(M);P,J=s.joints(q,t,k);e,a,fov,roll=s.camera(q,t,k,J);sets=q.get('set','khali');sd=getattr(m,'LOOKS',{}).get(sets,{});kind=sd.get('kind',sets);w=WD.World(g,M,s.tex,e,t+q['t0'],sd.get('seed',getattr(m,'SEED',1)));o={n:val(x,t,k) for n,x in {**sd,**q.get('o',{})}.items()};w.o=o
        if kind not in WD.SETS and not hasattr(m,kind):die(f"shot {q['i']}: no set '{kind}'")
        (WD.SETS.get(kind) or getattr(m,kind))(w,o)
        for x in q.get('things',[]):
            f=x[0];kw={n:(val(v,t,k) if n!='act' else v) for n,v in x[1].items()} if len(x)>1 else {};fn=f if callable(f) else WD.VEHICLES.get(f) or getattr(WD,f,None) or getattr(m,f,None) or die(f"shot {q['i']}: no thing '{f}'");fn(w,**kw)
        s.oid={}
        for n,(p,c,A,ps,fa,j) in P.items():
            op,wd,tk=mouth(m,n,t+q['t0']);x,y,d=step(c.get('mood','normal'),t);a_,b_=MOOD[x],MOOD[y];z=float(sm(0,.22,d));mo=tuple(lerp(u,v,z) for u,v in zip(a_,b_));bt=(t+q['t0']+p.phase*1.7)%(2.7+.12*p.phase);bl=max(0,1-abs(bt-.09)/.085) if y not in('shock',) else 0
            st=dict(mood=mo,open=op,wide=wd,tk=tk if tk else 0.,blink=bl,gaze=j['gaze'],t=t+q['t0'],handl=HAND[A['sl']] if isinstance(A['sl'],str) else A['sl'],handr=HAND[A['sr']] if isinstance(A['sr'],str) else A['sr'],tears=val(c.get('tears',0),t,k),sweat=val(c.get('sweat',0),t,k),red=.8 if c.get('tears') else 0,sway=math.sin((t+p.phase)*2.2)*(1. if 'walk' in str(c.get('act')) or 'run' in str(c.get('act')) else .25))
            a0=g.top;M.actor=True;p.draw(g,j,st);M.actor=False;s.oid[n]=(a0+1,g.top+1,p.hid)
            for sd_,kk in((1,'l'),(-1,'r')):
                h=(c.get('hold') or {}).get(kk)
                if h:
                    h,ho=(h,{}) if isinstance(h,str) else h
                    if h not in WD.PROPS and not hasattr(m,h):die(f"shot {q['i']}: no prop '{h}'")
                    R=j['Rw'+kk];S=p.S;pw=j['wr'+kk]+R[:,2]*.088*S-R[:,1]*(.030 if h!='phone' else .026)*S
                    if h=='phone':R2=np.stack([np.cross(R[:,2],-R[:,1]),R[:,2],-R[:,1]],1)
                    elif h=='torch':R2=np.stack([R[:,0],R[:,2],-R[:,1]],1)
                    elif h in('bag','jhola'):R2=ry(fa+math.pi/2)
                    elif h=='parcel':pw=(j['wrl']+j['wrr'])/2+j['Rc'][:,2]*.13*S;R2=j['Rc']
                    elif h=='key':R2=ry(fa);pw=j['wr'+kk]+R[:,2]*.10*S
                    elif h=='lathi':R2=np.stack([R[:,1],R[:,0]*(-sd_),np.cross(R[:,1],R[:,0]*(-sd_))],1)
                    else:R2=ry(fa)
                    (WD.PROPS.get(h) or getattr(m,h))(w,R2,pw,S*ho.get('size',1.),ho)
        if q.get('fx'):q['fx'](w,t,k)
        ol=w.env.get('sky',True) and kind in('gali','highway','platform','chhat','khali') and w.o.get('tod','raat') not in('din','shaam');fl=q.get('fill',getattr(m,'FILL',1.) if ol else .30)
        if fl:d_=nrm(a-e);r_=nrm(np.cross(d_,(0,1,0)));w.lights.append(dict(type='lamp',pos=tuple(e-r_*.9+V(0,.8,0)+d_*.2),color='#ffd2a6',power=fl,range=11,people=True))
        en=dict(w.env,lights=w.lights);en.update(q.get('env',{}))
        for n in ('lights+',):en['lights']=en['lights']+list(q.get('env',{}).get(n,[]))
        s.J=J;return g,M,dict(eye=e,at=a,fov=fov,roll=roll),en
    def frame(s,t,hud=True):
        q=s.shot(t);g,M,cam,en=s.build(q,t-q['t0']);im=s.st.draw([g],M,cam,en,s.tex,t);fl=q.get('flash')
        if fl is not None:z=math.exp(-abs(t-q['t0']-fl)*9)*(t-q['t0']>=fl);im=(im*(1-z*.85)+255*z*.85).astype('u1')
        return s.hud(im,t) if hud else im
    # -------------------------------------------------------------- captions and cards
    def _txt(s,d,xy,t,z,fill,stroke=0,sc=(12,8,18),anchor='la',al=255):
        d.text(xy,t,font=font(z,fontfor(t)),fill=(*fill,al),stroke_width=stroke,stroke_fill=(*sc,al),anchor=anchor)
    def card(s,L_,z,bg,fg,al=1.,edge=None,marks=(),pad=.34):
        """rounded label with 1-3 rows; marks = {word: (style,progress)}"""
        k=(tuple(L_),round(z),bg,fg,edge,tuple(marks))
        if k in s.hudc:return s.hudc[k]
        f=[font(z,fontfor(x)) for x in L_];w=max(q.getlength(x) for q,x in zip(f,L_));ex=0
        for a,st in marks:
            if st in('x','ok'):ex=max(ex,z*.9)
        P=int(z*pad);h=z*1.02;W=int(w+P*2.7+ex);H=int(h*len(L_)+P*1.9);im=Image.new('RGBA',(W+10,H+12),(0,0,0,0));d=ImageDraw.Draw(im);d.rounded_rectangle([5,5,W+int(z*.10)+2,H+int(z*.14)+2],z*.24,fill=(8,6,14,190));d.rounded_rectangle([2,2,W,H],z*.24,fill=(*bg,255),outline=(*edge,255) if edge else (12,8,18,255),width=max(2,int(z*.09)))
        for i,(x,q) in enumerate(zip(L_,f)):
            y=2+P*.8+h*i+h/2
            for a,st in marks:
                if a in x:
                    u=q.getlength(x[:x.index(a)]);v=q.getlength(a);X=2+P+u
                    if st=='hl':d.rounded_rectangle([X-z*.10,y-h*.44,X+v+z*.10,y+h*.44],z*.14,fill=(255,205,64,255))
            d.text((2+P,y+z*.04),x,font=q,fill=(*fg,255),anchor='lm')
            for a,st in marks:
                if a in x:
                    u=q.getlength(x[:x.index(a)]);v=q.getlength(a);X=2+P+u
                    if st=='x':
                        d.line([X-z*.06,y+z*.03,X+v+z*.06,y-z*.06],fill=(222,38,30,255),width=max(3,int(z*.13)));c=2+P+q.getlength(x)+z*.48;r=z*.24
                        d.line([c-r,y-r,c+r,y+r],fill=(222,38,30,255),width=max(3,int(z*.17)));d.line([c-r,y+r,c+r,y-r],fill=(222,38,30,255),width=max(3,int(z*.17)))
                    if st=='ok':c=2+P+q.getlength(x)+z*.50;d.line([c-z*.26,y,c-z*.06,y+z*.22,c+z*.30,y-z*.26],fill=(24,150,74,255),width=max(3,int(z*.18)),joint='curve')
        s.hudc[k]=im;return im
    def hud(s,im,t):
        m=s.m;W,H=s.W,s.H;u=min(W,H)/1080;I=Image.fromarray(im);ov=Image.new('RGBA',I.size,(0,0,0,0));d=ImageDraw.Draw(ov);mx=int(W*(.055 if s.tall else .035));y0=int(H*(.115 if s.tall else .05));yl=y0;yr=y0;YEL=(255,205,64);INK=(24,16,28)
        def paste(c,x,y,a=1.):
            c=c if a>=.99 else Image.merge('RGBA',(*c.split()[:3],c.split()[3].point(lambda v:int(v*a))));ov.alpha_composite(c,(int(max(0,x)),int(max(0,y))))
        for h in getattr(m,'HUD',[]):
            if not(h['t0']-1e-3<=t<h['t1']):continue
            al=min(1,(t-h['t0'])/.14 if h['t0']>.05 else 1,(h['t1']-t)/.14+.02);k=h['kind']
            if k=='hook':   # white line(s) + yellow question
                A=h['a'].split('\n');z=h.get('size',88 if s.tall else 78)*u
                while max(font(z,fontfor(x)).getlength(x) for x in [*A,*h['b'].split('\n')])>W*(.90 if s.tall else .60) and z>20:z*=.96
                y=y0+(H*.0 if s.tall else 0);X=W/2 if s.tall else mx;an='ma' if s.tall else 'la'
                for x in A:s._txt(d,(X,y),x,z,(255,255,255),int(z*.11),anchor=an,al=int(255*al));y+=z*.98
                for x in h['b'].split('\n'):s._txt(d,(X,y),x,z*1.04,YEL,int(z*.11),anchor=an,al=int(255*al));y+=z*1.02
                for q in h.get('mark',[]):
                    if t>=q[0]:zz=z*.42*min(1,(t-q[0])/.12);cx=min(W-zz*1.1,X+font(z*1.04).getlength(h['b'])/2*(1 if s.tall else 2)+zz*1.2);cy=y-z*.55;[d.line([cx-zz*a,cy-zz,cx+zz*a,cy+zz],fill=(12,8,18,255),width=int(zz*.62)) for a in(1,-1)];[d.line([cx-zz*a,cy-zz,cx+zz*a,cy+zz],fill=(232,40,32,255),width=int(zz*.36)) for a in(1,-1)]
                yl=y+z*.2
            elif k=='ask':
                mk=[]
                for q in h.get('mark',[]):
                    if t>=q[0] and (len(q)<4 or q[3] is None or t<m.T(q[3])):mk=[x for x in mk if x[0]!=q[1]]+[(q[1],q[2])]
                c=s.card(h['text'].split('\n'),h.get('size',52 if s.tall else 40)*u,(247,242,232),INK,marks=mk);paste(c,mx,yl,al);yl+=c.size[1]+int(6*u)
            elif k in('rule','share','clock','part'):
                bg,fg,ed={'rule':((255,255,255),INK,None),'share':((22,16,26),YEL,YEL),'part':((22,16,26),YEL,YEL),'clock':((206,216,255),(20,24,60),None)}[k];c=s.card(h['text'].split('\n'),h.get('size',{'rule':42,'share':44,'part':46,'clock':42}[k])*u,bg,fg,edge=ed);paste(c,mx,yl,al);yl+=c.size[1]+int(6*u)
            elif k=='meter':   # num: big number + label ; dots: lamps ; bar
                v=None
                for q in h['keys']:
                    if t>=q[0]:v=q[1];lt=q[0]
                if v is None:continue
                z=h.get('size',38 if s.tall else 32)*u;st=h.get('style','num');fl=max(0,1-(t-lt)/.35);lab=h['label'];w=int(max(font(z*.78,fontfor(lab)).getlength(lab)+z*1.2,z*5.6));hh=int(z*2.55);c=Image.new('RGBA',(w+6,hh+6),(0,0,0,0));e=ImageDraw.Draw(c);e.rounded_rectangle([2,2,w,hh],z*.3,fill=(16,12,24,240),outline=(255,205,64,int(255*fl)) if fl>0 else (60,52,74,255),width=max(2,int(z*.10)));e.text((w/2,z*.66),lab,font=font(z*.78,fontfor(lab)),fill=(238,234,226,255),anchor='mm')
                if st=='num':x=str(v);bad=h.get('bad');col=(255,92,70) if bad is not None and isinstance(v,(int,float)) and v<=bad else YEL;x+=h.get('unit','');e.text((w/2,z*1.68),x,font=font(z*1.45,fontfor(x)),fill=(*col,255),anchor='mm')
                else:
                    n=h.get('of',6);r=z*.24;st_=(w-z*.9)/n
                    for i in range(n):X=z*.45+st_*(i+.5);onn=i<v;col=((255,92,70) if (v<=h.get('bad',0) if not h.get('rise') else v>=h.get('bad',99)) else YEL) if onn else (62,54,76);e.ellipse([X-r,z*1.66-r,X+r,z*1.66+r],fill=(*col,255))
                paste(c,W-mx-w-4,yr if h.get('at')!='left' else yl,al);yr+=c.size[1]+int(6*u)
        for l in m.L.values():   # captions
            if not(l['start']-.01<=t<l['end']+getattr(m,'HOLD',.35)) or getattr(m,'CAPTIONS',True) is False:continue
            nx=m.L.get(l['id']+1)
            if nx and t>=nx['start']-.01:continue
            z=(52 if s.tall else 46)*u;nm=l['who']+': ';col=hexc(m.CAST.get(l['who'],{}).get('caption') or CAPC[list(m.CAST).index(l['who'])%len(CAPC)] if l['who'] in m.CAST else '#c9c9d2');MW=W*(.80 if s.tall else .56);rows=[[]];x=0;sp=font(z).getlength(' ');it=[(nm.strip(),tuple(int(255*q) for q in col),0)]+[(q[0],None,q) for q in l['words']];it=[(('“' if i==1 else '')+a+('”' if i==len(it)-1 else ''),b,c) for i,(a,b,c) in enumerate(it)]
            for a,b,c in it:
                q=font(z,fontfor(a)).getlength(a)
                if x+q>MW and rows[-1]:rows.append([]);x=0
                rows[-1].append((a,b,c,x,q));x+=q+sp
            y=H*(.695 if s.tall else .865)-z*.52*len(rows)*(1 if not s.tall else 0);
            for r in rows:
                wd=r[-1][3]+r[-1][4];x0=(W-wd)/2
                for a,b,c,xx,q in r:
                    if c and t<c[1]-.02:continue
                    act_=c and (t<c[2]+.02);s._txt(d,(x0+xx,y),a,z,b or (YEL if act_ else (255,255,255)),max(2,int(z*.13)),anchor='la')
                y+=z*1.08
        I.paste(Image.alpha_composite(I.convert('RGBA'),ov).convert('RGB'));return np.asarray(I)
CAPC=['#ffb3c9','#ffd45e','#8fd0ff','#b9f0a8','#ffb27a','#d9b8ff','#9af0e0','#ffffff']
# ------------------------------------------------------------------ sound
def snd(n,i=0):
    f=sorted(glob.glob(os.path.join(DATA,'snd',n+'_*.ogg')))
    if not f:die(f'no sound "{n}". There are: '+' '.join(sorted({re.sub(r"_\d+$","",os.path.basename(x)[:-4]) for x in glob.glob(DATA+"/snd/*.ogg")}))+' beep ding buzz hum cable')
    return f[i%len(f)]
_C={}
def wavof(n,i=0):
    if (n,i) in _C:return _C[n,i]
    t=lambda d:np.arange(int(d*SR))/SR
    if n=='beep':a=t(.16);y=np.sin(2*math.pi*1320*a)*np.minimum(1,a*200)*np.exp(-a*9)*.5
    elif n=='ding':a=t(1.3);y=(np.sin(2*math.pi*988*a)+.5*np.sin(2*math.pi*1976*a)+.25*np.sin(2*math.pi*2960*a))*np.exp(-a*4.2)*.4
    elif n=='buzz':a=t(1.0);y=np.sign(np.sin(2*math.pi*430*a))*.22*np.minimum(1,(1-a)*30)*np.minimum(1,a*200)*(.75+.25*np.sin(2*math.pi*12*a));y=np.convolve(y,np.ones(12)/12,'same')
    elif n=='hum':a=t(6);r=np.random.default_rng(3).normal(0,1,len(a));y=.10*np.sin(2*math.pi*58*a)+.06*np.sin(2*math.pi*116*a+.3)+np.convolve(r,np.ones(90)/90,'same')*.25
    elif n=='engine':a=t(4);y=.16*np.sin(2*math.pi*62*a+.6*np.sin(2*math.pi*5*a))+.10*np.sin(2*math.pi*93*a)+np.convolve(np.random.default_rng(4).normal(0,1,len(a)),np.ones(60)/60,'same')*.3
    elif n=='horn':a=t(.9);y=(np.sin(2*math.pi*410*a)+np.sin(2*math.pi*515*a)+.4*np.sin(2*math.pi*820*a))*.22*np.minimum(1,a*60)*np.minimum(1,(.9-a)*14)
    else:y=rd(snd(n,i),SR,2);_C[n,i]=y;return y
    y=np.stack([y,y]).astype('f4');_C[n,i]=y;return y
AMB={'lift':[('hum',.55)],'ghar':[('amb_clock',.30)],'rasoi':[('amb_clock',.18)],'gali':[('amb_crickets',.30),('amb_night',.20)],'highway':[('amb_wind',.35),('amb_crickets',.22)],'atm':[('hum',.35)],'platform':[('amb_wind',.30),('amb_night',.15)],'chhat':[('amb_wind',.28),('amb_crickets',.22)],'khali':[]}
def cmd_sound(W):
    m=load(W);N=int(m.END_*SR);bus=np.zeros((2,N));vo=np.zeros(N);r=random.Random(getattr(m,'SEED',1));x=rd(W+'/work/voice.wav');base=getattr(m,'MUSIC','tension')
    for a,b,o in m.cuts:
        y=x[int(a*SR):int(b*SR)].astype('f8').copy();f=min(200,len(y)//2);y[:f]*=np.linspace(0,1,f);y[-f:]*=np.linspace(1,0,f);i=int(o*SR);y=y[:max(0,N-i)];vo[i:i+len(y)]+=y
    a=np.abs(vo);ac=a[a>a.max()*.03];vo*=.125/max(np.sqrt((ac**2).mean()),1e-6);vp=float(np.max(np.abs(vo)));vo*=min(1.,0.85/max(vp,1e-6))
    def put(y,t,g=1.,pan=0.,bus=bus):
        i=int(t*SR);y=y[:,-i:] if i<0 else y;i=max(0,i);y=y[:,:max(0,N-i)];bus[0,i:i+y.shape[1]]+=y[0]*g*min(1,1-pan);bus[1,i:i+y.shape[1]]+=y[1]*g*min(1,1+pan)
    def loop(n,a,b,g,bus,fi=.4):
        y=wavof(n);L_=int((b-a)*SR)
        if L_<100:return
        y=np.tile(y,(1,L_//y.shape[1]+1))[:,:L_].astype('f8').copy();f=min(int(fi*SR),L_//2);y[:,:f]*=np.linspace(0,1,f);y[:,-f:]*=np.linspace(1,0,f);put(y,a,g,0,bus)
    amb=np.zeros((2,N));mus=np.zeros((2,N));i=0;S=m.S
    while i<len(S):   # room tone per set
        j=i
        while j+1<len(S) and S[j+1].get('set')==S[i].get('set'):j+=1
        k=getattr(m,'LOOKS',{}).get(S[i].get('set'),{}).get('kind',S[i].get('set'));[loop(n,S[i]['t0'],S[j]['t0']+S[j]['T'],g,amb) for n,g in getattr(m,'AMBIENCE',{}).get(S[i].get('set'),AMB.get(k,[]))];i=j+1
    M=[[S[0].get('music',base),0.]]
    for s in S[1:]:
        if 'music' in s and s['music']!=M[-1][0]:M.append([s['music'],s['t0']])
    for (n,a),b in zip(M,[q[1] for q in M[1:]]+[m.END_]):
        if n and n!='none':loop('mus_'+n,a,min(m.END_,b+.5),.55,mus,.7)
    for s in S:
        for q in s.get('sfx',[]):n,t,*o=q;put(wavof(n,r.randrange(9)),s['t0']+(t if t>=0 else s['T']+t),(o[0] if o else 1.)*.5,o[1] if len(o)>1 else 0)
        for n,c in s.get('chars',{}).items():
            A=c.get('act','stand')
            if isinstance(A,str) and A.split('call')[0].split('hold')[0] in('walk','run','sneak','stagger') and not c.get('silent'):
                sp={'run':1.55,'sneak':.62,'stagger':.75}.get(A,1.)*c.get('opt',{}).get('rate',1.);p=m.people[n].phase;q=math.ceil(p*sp*2);
                while q/(2*sp)-p<s['T']:put(wavof('step_concrete',r.randrange(5)),s['t0']+q/(2*sp)-p,.16 if A!='run' else .24);q+=1
    e=np.convolve(np.abs(vo[::480]),np.ones(16)/16,'same');d=np.convolve((e>.006).astype('f8'),np.ones(40)/40,'same');duck=np.interp(np.arange(N),np.arange(len(d))*480,d)
    y=bus+amb*(.8-.25*duck)*getattr(m,'AMBVOL',1.)+mus*(.75-.42*duck)*getattr(m,'MUSICVOL',1.)
    for s in S:
        for a,b in s.get('mute',[]):i,j=int((s['t0']+a)*SR),int((s['t0']+b)*SR);y[:,i:j]*=.05
    y=y+np.stack([vo,vo]);yp=float(np.max(np.abs(y)));y*=min(1.,0.92/max(yp,1e-6));f=int(.12*SR);y[:,-f:]*=np.linspace(1,0,f);t_=W+'/work/mix.raw.wav';subprocess.run([*FF,'-f','f32le','-ar',str(SR),'-ac','2','-i','-',t_],input=y.T.astype('f4').tobytes(),check=True);subprocess.run([*FF,'-i',t_,'-af','loudnorm=I=-14:TP=-1.5:LRA=11','-ar',str(SR),W+'/work/mix.wav'],check=True);os.remove(t_);print(f'SOUND OK {m.END_:.1f}s')
# ------------------------------------------------------------------ commands
def tile(ims,cols,p):
    while len(ims)%cols:ims.append(np.zeros_like(ims[0]))
    Image.fromarray(np.vstack([np.hstack(ims[i:i+cols]) for i in range(0,len(ims),cols)])).save(p,quality=90);print('LOOK AT',p)
def cmd_cast(W):
    m=load(W,False);O=[];md=['normal','worry','angry','happy','fear','shock','sad','laugh'];os.makedirs(W+'/work',exist_ok=True)
    for i,(n,c) in enumerate(m.CAST.items()):
        p=Person(n,c)
        for v in(0,1,2):
            M=Mats();g=Geo(M);A=act(['stand','talk','fear'][v],1.,p.phase,.5,{});j=solve(p,A,(0,0,0),[.0,.35,-.35][v]);p.draw(g,j,dict(mood=MOOD[['normal','happy','fear'][v]],open=0,wide=.3,tk=0,blink=0,gaze=(0,0),t=1.,handl=HAND[A['sl']],handr=HAND[A['sr']],sweat=0));S=Stage(420,620,1.5);h=j['head'];z=(2.0*p.S,h[1]*.56) if v==0 else (.62,h[1]-.08)
            en=dict(WD.MOODS['ghar'],sky=True,skyT='#2a3a78',skyH='#3a4c94',lights=[dict(type='spot',pos=(-1.8,h[1]+1.2,2.6),dir=(1.8,-1.2,-2.6),color='#ffdcae',power=1.6,range=9,cone=45,shadow=True),dict(type='lamp',pos=(2,2,-1),color='#5a7dff',power=1.2,range=6)]);im=S.draw([g],M,dict(eye=(0,z[1]+.05,z[0]/2/math.tan(.2)),at=(0,z[1],0),fov=math.degrees(.4)),en)
            if v==0:I=Image.fromarray(im);ImageDraw.Draw(I).text((210,14),n,font=font(34,fontfor(n)),fill=(255,212,94),stroke_width=4,stroke_fill=(12,8,18),anchor='ma');im=np.asarray(I)
            O.append(im)
    tile(O,6,W+'/work/cast.jpg')
def pick(m,a):
    if not a:return m.S
    Q=set()
    for x in a.split(','):b=x.split('-');Q|=set(range(int(b[0]),int(b[-1])+1))
    return [s for s in m.S if s['i'] in Q]
def cmd_sheet(W,which=None,at=None):
    m=load(W);mv=Movie(m,360 if m.RATIO=='9:16' else 300,1.5);O=[];N=6 if mv.tall else 4;A=[at] if at is not None else [.12,.55,.95];os.makedirs(W+'/work',exist_ok=True);n=0
    for f in glob.glob(W+'/work/sheet_*.jpg'):os.remove(f)
    for s in pick(m,which):
        for a in A:
            im=mv.frame(s['t0']+s['T']*a);I=Image.fromarray(im);ImageDraw.Draw(I).text((6,4),f"{s['i']}  {s['t0']+s['T']*a:.1f}s",font=font(20),fill=(120,255,160),stroke_width=3,stroke_fill=(0,0,0));O.append(np.asarray(I))
            if len(O)==N*(3 if mv.tall else 5):n+=1;tile(O,N,f'{W}/work/sheet_{n}.jpg');O=[]
    if O:n+=1;tile(O,N,f'{W}/work/sheet_{n}.jpg')
def cmd_check(W):
    m=load(W);mv=Movie(m,216,1.);E,Nt=[],[]
    for l in m.L.values():
        if l['who'] not in m.CAST:Nt.append(f"L{l['id']}: speaker '{l['who']}' is not in CAST (fine only for a voice that is never seen)")
    for s in m.S:
        C_=s.get('chars',{});i=s['i']
        if s['T']>7.5:Nt.append(f"shot {i}: {s['T']:.1f}s is long, cut it or move the camera")
        if s['T']<.45:Nt.append(f"shot {i}: only {s['T']:.2f}s")
        if (i>1 or s['T']>9) and s['T']<=0:E.append(f'shot {i}: no time')
        vis={n:0 for n in C_};lum=[]
        for a in(.15,.5,.9):
            t=s['t0']+s['T']*a
            try:im=mv.frame(t,False)
            except SystemExit as e:E.append(str(e));break
            lum.append(im.mean());h=mv.st.seen(60000)
            for n,(a0,a1,hd) in mv.oid.items():vis[n]=max(vis[n],h[hd])
            J=mv.J;ns=list(J)
            for x in range(len(ns)):
                if np.linalg.norm(J[ns[x]]['head']-mv.eye_)<.24:E.append(f"shot {i}: the camera is inside {ns[x]}")
                for y in range(x+1,len(ns)):
                    d=np.linalg.norm((J[ns[x]]['pel']-J[ns[y]]['pel']))
                    if d<.27 and 'hug' not in str(C_[ns[x]].get('act'))+str(C_[ns[y]].get('act')):E.append(f'shot {i}: {ns[x]} and {ns[y]} stand inside each other ({d:.2f} m)')
        on=s.get('cam',{}).get('on');on=[on] if isinstance(on,str) else on or []
        for n in on:
            if vis.get(n,1)<.0015:Nt.append(f"shot {i}: {n}'s face is not visible (turn the character, change cam angle)")
        for l in m.L.values():
            ov=min(l['end'],s['t0']+s['T'])-max(l['start'],s['t0'])
            if ov>.8*(l['end']-l['start']) and ov>1.2 and C_ and l['who'] in m.CAST and vis.get(l['who'],0)<.001 and not s.get('reaction'):Nt.append(f"shot {i}: L{l['id']} is spoken by {l['who']} who is not seen (ok for a reaction: add reaction=True)")
        if lum and max(lum)<14:E.append(f'shot {i}: almost black (brightness {max(lum):.0f} of 255)')
    if m.S[0]['T']>4.5:Nt.append('the first shot is longer than 4.5s: the hook must move')
    for x in dict.fromkeys(E):print('ERROR',x)
    for x in dict.fromkeys(Nt):print('note ',x)
    print('CHECK '+('FAILED' if E else 'OK'),f'{len(m.S)} shots, {m.END_:.1f}s, average shot {m.END_/len(m.S):.1f}s');return not E
_mv=None
def _init(W,H):
    global _mv;cv2.setNumThreads(1);_mv=Movie(load(W),H)
def _chunk(a):
    f0,f1,p=a
    if os.path.exists(p):return p,0
    m=_mv;t0=time.time();x=subprocess.Popen([*FF,'-f','rawvideo','-pix_fmt','rgb24','-s',f'{m.W}x{m.H}','-r',str(m.m.FPS),'-i','-','-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-r',str(m.m.FPS),'-video_track_timescale','30000',p+'.t.mp4'],stdin=subprocess.PIPE)
    for f in range(f0,f1):x.stdin.write(np.ascontiguousarray(m.frame((f+.5)/m.m.FPS)).tobytes())
    x.stdin.close()
    if x.wait():die('ffmpeg failed')
    os.replace(p+'.t.mp4',p);return p,time.time()-t0
def chunks(m,W,H):
    d=W+f'/work/seg{H or 0}';os.makedirs(d,exist_ok=True);eng=hashlib.md5(b''.join(open(os.path.join(HERE,f),'rb').read() for f in('render.py','people.py','world.py','make.py'))).hexdigest();O=[];rep=lambda x:re.sub(r'at 0x[0-9a-f]+','',repr(x));src=open(W+'/story.py',encoding='utf-8').read();fn=re.findall(r'^def [\s\S]*?(?=^\S|\Z)',src,re.M)
    F_=lambda t:int(round(t*m.FPS));
    for s in m.S:
        a,b=F_(s['t0']),F_(s['t0']+s['T']);ls=[l for l in m.L.values() if l['end']+.6>s['t0'] and l['start']<s['t0']+s['T']];hd=[h for h in getattr(m,'HUD',[]) if h['t1']>s['t0'] and h['t0']<s['t0']+s['T']];key=eng+rep([(k,v) for k,v in s.items() if k not in('sfx','music')])+rep([m.CAST,getattr(m,'LOOKS',{}),getattr(m,'SEED',1),m.FPS,m.RATIO])+rep(ls)+rep(hd)+(''.join(fn) if s.get('fx') or 'function' in repr(s) else '')
        for f in range(a,b,75):g=min(b,f+75);O.append((f,g,f'{d}/{hashlib.md5((key+str((f,g))).encode()).hexdigest()[:16]}.mp4'))
    return O
def cmd_render(W,budget=540,H=None):
    import multiprocessing as mp
    m=load(W);O=chunks(m,W,H);todo=[o for o in O if not os.path.exists(o[2])];t0=time.time();n=max(1,min(os.cpu_count() or 1,8));print(f'{len(O)} pieces, {len(todo)} to do, {n} workers',flush=True);done=len(O)-len(todo)
    if todo:
        with mp.get_context('spawn').Pool(n,_init,(W,H)) as P:
            it=iter(todo);run=[]
            while True:
                while len(run)<n+1 and time.time()-t0<budget:
                    x=next(it,None)
                    if x is None:break
                    run.append(P.apply_async(_chunk,(x,)))
                if not run:break
                r=[q for q in run if q.ready()]
                for q in r:q.get();done+=1;run.remove(q);print(f'{done}/{len(O)}  {time.time()-t0:.0f}s',flush=True)
                time.sleep(.2)
    left=sum(not os.path.exists(o[2]) for o in O);print('RENDER DONE' if not left else f'NOT FINISHED: {left} pieces left. Run the same command again.');return not left
def cmd_final(W,H=None):
    m=load(W);O=chunks(m,W,H);miss=[o for o in O if not os.path.exists(o[2])]
    if miss:die(f'{len(miss)} pieces are not rendered yet. Run render again.')
    if not os.path.exists(W+'/work/mix.wav'):cmd_sound(W)
    l=W+'/work/list.txt';open(l,'w').write(''.join(f"file '{os.path.abspath(o[2])}'\n" for o in O));n=re.sub(r'[^\w\- ]','',getattr(m,'TITLE','video')).strip() or 'video';p=f'{W}/{n}.mp4';subprocess.run([*FF,'-f','concat','-safe','0','-i',l,'-i',W+'/work/mix.wav','-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart','-shortest','-map_metadata','-1',p],check=True);d=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',p],capture_output=True,text=True).stdout);print(f'FINISHED {p}  {d:.1f}s')
    if abs(d-m.END_)>.3:print('NOTE: length should be',m.END_)
if __name__=='__main__':
    a=sys.argv[1:];op={};pos=[];it=iter(a)
    for x in it:
        if x.startswith('--'):op[x[2:].split('=')[0]]=x.split('=')[1] if '=' in x else next(it)
        else:pos.append(x)
    if not pos:raise SystemExit(__doc__)
    c,*r=pos;H=int(op['height']) if 'height' in op else None
    if c=='new':
        os.makedirs(r[0],exist_ok=True)
        for f in('story.py','script.txt'):
            if not os.path.exists(f'{r[0]}/{f}'):open(f'{r[0]}/{f}','w',encoding='utf-8').write(open(f'{DATA}/example/{f}',encoding='utf-8').read())
        print('NEW',r[0])
    elif c=='listen':cmd_listen(r[0])
    elif c=='voice':cmd_voice(*r[:2])
    elif c=='tts':cmd_tts(r[0])
    elif c=='cast':cmd_cast(r[0])
    elif c=='check':sys.exit(0 if cmd_check(r[0]) else 1)
    elif c=='sheet':cmd_sheet(r[0],r[1] if len(r)>1 else None,float(op['at']) if 'at' in op else None)
    elif c=='sound':cmd_sound(r[0])
    elif c=='render':cmd_render(r[0],float(op.get('budget',540)),H)
    elif c=='final':cmd_final(r[0],H)
    else:raise SystemExit(__doc__)
