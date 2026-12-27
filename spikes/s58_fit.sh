# S58: pictures of the opening at many window sizes, side by side. bash s58_fit.sh <outdir> <site>
O=$1; cd "$(dirname "$0")"; Z="675x380 844x390 675x520 390x844 768x1024 1000x420 1366x640 1440x810 1920x940"
shoot() { z=$1; mkdir -p $O/$z; timeout 70 node s40_look.mjs $O/$z ${z%x*} ${z#*x} "$2" "top=await w(5000);const h=\$('h1').getBoundingClientRect(),b=[...document.querySelectorAll('.hero a,.hero button')].pop().getBoundingClientRect();return ['name from',Math.round(h.top),'buttons to',Math.round(b.bottom),'of',innerHeight,'hem',document.documentElement.style.getPropertyValue('--hem')].join(' ')" "b=await at(${AT:-.2})" 2>&1 | grep -E '^top|rror' | sed "s/^/$z /"; }
set -- "$O" "$2"; export SITE=$2; one() { shoot $1 "$SITE"; [ -f $O/$1/b.jpg ] || shoot $1 "$SITE"; }
if [ -n "$ONLY" ]; then one $ONLY; else n=0; for w in $Z; do one $w & n=$((n+1)); [ $((n%3)) = 0 ] && wait; done; wait; fi
python - $O $Z <<'P'
import sys; from PIL import Image
O,*Z=sys.argv[1:]; H=300; r=[]
for n in ('top','b'): r+=[[Image.open(f'{O}/{z}/{n}.jpg').convert('RGB') for z in Z[i:i+5]] for i in (0,5)]
r=[[i.resize((round(i.width*H/i.height),H)) for i in l] for l in r]; s=Image.new('RGB',(max(sum(i.width+8 for i in l) for l in r),len(r)*(H+8)),'white')
for k,l in enumerate(r):
  x=0
  for i in l: s.paste(i,(x,k*(H+8))); x+=i.width+8
s.save(O+'/sheet.jpg',quality=90)
P
