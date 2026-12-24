# Glow, colour and a fine grain. usage: post.py in.png out.jpg [saturation] [bloom]
import sys, numpy as np
from PIL import Image, ImageFilter
i=Image.open(sys.argv[1]).convert("RGB"); w,h=i.size; sat=float(sys.argv[3]) if len(sys.argv)>3 else 1.22; bl=float(sys.argv[4]) if len(sys.argv)>4 else .55
a=np.asarray(i,np.float32)/255; lum=a@np.array([.3,.59,.11],np.float32); hi=a*np.clip((a.max(2)-.72)/.28,0,1)[...,None]**1.5
him=Image.fromarray((hi*255).astype("uint8")); acc=np.zeros_like(a)
for r,k in ((w/260,.5),(w/90,.38),(w/28,.3)): acc+=np.asarray(him.filter(ImageFilter.GaussianBlur(r)),np.float32)/255*k
a=1-(1-a)*(1-np.clip(acc*bl*1.6,0,1)); g=(a@np.array([.3,.59,.11],np.float32))[...,None]; a=g+(a-g)*sat
a=np.clip(a,0,1); a=a+(a*a*(3-2*a)-a)*.35
y,x=np.mgrid[0:h,0:w]; v=1-.34*np.clip(np.hypot((x/w-.5)*1.15,(y/h-.5)*1.05)-.28,0,1)**1.4*2; a*=v[...,None]
a+=np.random.default_rng(1).normal(0,.008,(h,w,1)); Image.fromarray((np.clip(a,0,1)*255).astype("uint8")).save(sys.argv[2],quality=90,optimize=True,progressive=True,subsampling=0)
