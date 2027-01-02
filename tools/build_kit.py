# Convert the licensed OBJ kit into a compact binary for the designer:
#   'FKD1' | u32 jsonLen | json | pad4 | binary blobs
import sys, json, struct, numpy as np
src, dst = sys.argv[1], sys.argv[2]
V=[];VT=[];VN=[];groups={};cur=None
for line in open(src,encoding='latin-1'):
    if line.startswith('v '): V.append([float(x) for x in line.split()[1:4]])
    elif line.startswith('vt '): VT.append([float(x) for x in line.split()[1:3]])
    elif line.startswith('vn '): VN.append([float(x) for x in line.split()[1:4]])
    elif line.startswith('o '): cur=line.split(None,1)[1].strip(); groups[cur]=[]
    elif line.startswith('f '):
        groups[cur].append([tuple(int(a) if a else 0 for a in t.split('/')) for t in line.split()[1:]])
V=np.array(V,np.float64);VT=np.array(VT,np.float64);VN=np.array(VN,np.float64)
BODY_Z=-2.6
islands=[];meshes=[];blobs=bytearray()
def blob(arr):
    global blobs
    while len(blobs)%4: blobs+=b'\0'
    off=len(blobs); blobs+=arr.tobytes(); return off
for mi,(g,faces) in enumerate(groups.items()):
    par={}
    def f(a):
        while par.setdefault(a,a)!=a: par[a]=par[par[a]]; a=par[a]
        return a
    for fc in faces:
        for t in fc[1:]: par[f(t[1])]=f(fc[0][1])
    roots={}
    fisl=[roots.setdefault(f(fc[0][1]),len(roots)) for fc in faces]
    # stats per island
    nI=len(roots); base=len(islands)
    st=[dict(P=[],area=0.0,edges={}) for _ in range(nI)]
    for fc,ii in zip(faces,fisl):
        s=st[ii]
        for t in fc: s['P'].append(V[t[0]-1])
        for k in range(1,len(fc)-1):
            p0,p1,p2=V[fc[0][0]-1],V[fc[k][0]-1],V[fc[k+1][0]-1]
            s['area']+=np.linalg.norm(np.cross(p1-p0,p2-p0))/2
        n=len(fc)
        for k in range(n):
            a,b=fc[k][1],fc[(k+1)%n][1]
            key=(min(a,b),max(a,b))
            s['edges'][key]=s['edges'].get(key,0)+1
    for ii,s in enumerate(st):
        P=np.array(s['P']); c=P.mean(0); A=s['area']; ymax=P[:,1].max()
        if mi==0:
            if A>3000: part='front' if c[2]>BODY_Z else 'back'
            elif abs(c[0])>15 and A>500: part='sleeveL' if c[0]>0 else 'sleeveR'
            elif abs(c[0])>20: part='cuff'
            elif c[1]>145: part='collar'
            else: part='hem'
        else:
            if c[1]<55: part=('sockL' if c[0]>0 else 'sockR') if A>1000 else 'sockCuff'
            elif c[1]>99: part='waistband'
            elif A<300: part='shortsHem'
            else: part=('shorts'+('F' if c[2]>BODY_Z else 'B')+('L' if c[0]>0 else 'R'))
        # boundary loops in uv
        bd=[k for k,v in s['edges'].items() if v==1]
        adj={}
        for a,b in bd: adj.setdefault(a,[]).append(b); adj.setdefault(b,[]).append(a)
        seen=set(); loops=[]
        for a,b in bd:
            if (a,b) in seen: continue
            seen.add((a,b)); loop=[a]; prev=a; curv=b
            while curv!=a and len(loop)<20000:
                loop.append(curv)
                nxt=None
                for x in adj[curv]:
                    e=(min(curv,x),max(curv,x))
                    if e not in seen: nxt=x; break
                if nxt is None: break
                seen.add((min(curv,nxt),max(curv,nxt))); prev,curv=curv,nxt
            loops.append([round(float(x),5) for t in loop for x in VT[t-1][:2]])
        loops.sort(key=len, reverse=True)
        islands.append(dict(mesh=mi,part=part,centroid=[round(float(x),2) for x in c],area=round(A,1),ymax=round(float(ymax),2)))
    # unify vertices
    key={};pos=[];uv=[];nor=[];isl=[];ind=[]
    for fc,ii in zip(faces,fisl):
        ids=[]
        for t in fc:
            k=(t[0],t[1],t[2])
            if k not in key:
                key[k]=len(pos); pos.append(V[t[0]-1]); uv.append(VT[t[1]-1][:2]); nor.append(VN[t[2]-1]); isl.append(base+ii)
            ids.append(key[k])
        for k in range(1,len(ids)-1): ind+= [ids[0],ids[k],ids[k+1]]
    pos=np.array(pos);uv=np.array(uv);nor=np.array(nor);nor/=np.linalg.norm(nor,axis=1,keepdims=True)+1e-9
    lo=pos.min(0);hi=pos.max(0)
    q=np.round((pos-lo)/(hi-lo)*65535).astype(np.uint16)
    quv=np.round(np.clip(uv,0,1)*65535).astype(np.uint16)
    qn=np.round(nor*127).astype(np.int8)
    m=dict(name=g,vertexCount=len(pos),indexCount=len(ind),min=lo.round(4).tolist(),max=hi.round(4).tolist(),
        pos=blob(q),uv=blob(quv),normal=blob(qn),island=blob(np.array(isl,np.uint8)),index=blob(np.array(ind,np.uint16 if len(pos)<65536 else np.uint32)),
        indexType='u16' if len(pos)<65536 else 'u32')
    meshes.append(m)
# landmarks
P1=V  # all
def topAt(part):
    best=-1e9
    for fc in groups[list(groups)[0]]:
        pass
    return best
hdr=dict(version=1,units='cm',up='y',front='+z',meshes=meshes,islands=islands)
js=json.dumps(hdr,separators=(',',':')).encode()
while (8+len(js))%4: js+=b' '
open(dst,'wb').write(b'FKD1'+struct.pack('<I',len(js))+js+bytes(blobs))
print('islands',[(i['part'],i['area']) for i in islands]); print('json',len(js),'blobs',len(blobs))
