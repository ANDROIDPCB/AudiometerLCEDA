"""Pocket M0.1 | millimetres, PCB top at z=0, user facing -Z.
Run via build.py. All parts are defined in common assembly coordinates.
"""
import cadquery as cq
from basis import P, xy

x0,y0,x1,y1 = P['case_xy']
wall,R,seam,back = (P[k] for k in ('wall','outer_radius','split_z','rear_z'))
bw,bh,t = P['board']
lcd,key,cell = (P[k] for k in ('display','key','battery'))
dx,dy = lcd['center']
kx,ky = xy('SW4')
mx,my = P['mic_xy']
sx,sy = xy('SW1')
bx,by,ex,ey = cell['pocket_xy']
glass = -round(t+lcd['pcb_gap']+lcd['total'],4)
inside = round(glass-lcd['glass_clearance'],4)
front = inside-P['face_thickness']
rear = back-wall
joint = 6.0
stop = inside+1.10+key['travel']
pad = -t-lcd['pcb_gap']-1.0
axes = P['jack_axes_yz']


def block(xa,xb,ya,yb,za,zb,r=0):
    q=cq.Workplane('XY',origin=((xa+xb)/2,(ya+yb)/2,(za+zb)/2)).box(xb-xa,yb-ya,zb-za)
    return q.edges('|Z').fillet(r) if r else q


def rect(x,y,w,h,a,b,r=0):
    return block(x-w/2,x+w/2,y-h/2,y+h/2,a,b,r)


def disk(x,y,r,a,b):
    return cq.Workplane('XY',origin=(x,y,a)).circle(r).extrude(b-a)


def lateral(x,y,z,r,length):
    return cq.Workplane('YZ',origin=(x,y,z)).circle(r).extrude(length)


def cover(is_front):
    a,b=(front,seam) if is_front else (seam,back)
    out=block(x0,x1,y0,y1,a,b,R).edges('<Z' if is_front else '>Z').fillet(2.7)
    a,b=(inside,seam+1) if is_front else (seam-1,rear)
    cavity=block(x0+wall,x1-wall,y0+wall,y1-wall,a,b,R-wall)
    return out.cut(cavity)


def port_marks(q):
    # Single-stroke-size stencil polygons. In the front view +Y points DOWN.
    # Label the physical sides by net name, not by the channel's position in a photo.
    letters={
        'L':[(0,0),(.53,0),(.53,2.62),(2.07,2.62),(2.07,3.15),(0,3.15)],
        'R':[(0,0),(1.69,0),(2.22,.53),(2.22,1.42),(1.69,1.95),(1.49,1.95),
             (2.34,3.15),(1.65,3.15),(.85,1.95),(.53,1.95),(.53,3.15),(0,3.15)],
        '3':[(0,0),(1.99,0),(1.99,3.15),(0,3.15),(0,2.64),(1.48,2.64),(1.48,1.82),
             (.35,1.82),(.35,1.31),(1.48,1.31),(1.48,.51),(0,.51)],
        '5':[(0,0),(1.99,0),(1.99,.51),(.51,.51),(.51,1.31),(1.99,1.31),(1.99,3.15),
             (0,3.15),(0,2.64),(1.48,2.64),(1.48,1.82),(0,1.82)]}
    for ref,text in [('J4','R'),('J7','3.5'),('J3','L')]:
        y=axes[ref][0]
        q=q.cut(rect(77.4,y,2.2,.54,front-.1,front+.36,.22))
        for i,char in enumerate(text):
            x=75.35-2.22 if len(text)==1 else [69.88,72.62,73.37][i]
            if char=='.':
                q=q.cut(disk(x,y+1.26,.31,front-.1,front+.36))
                continue
            tool=cq.Workplane('XY',origin=(x,y-1.575,front-.1)).polyline(letters[char]).close().extrude(.46)
            if char=='R':
                tool=tool.cut(rect(x+1.105,y-.6,1.15,.9,front-.3,front+.7,.18))
            q=q.cut(tool)
    return q


def face():
    q=cover(True)
    # 0.75 mm bonded clear sheet, 0.15 mm adhesive and a 0.05 mm recess.
    q=q.cut(rect(dx,dy,30.4,19.4,front-.5,front+.95,2.3))
    q=q.cut(rect(dx,dy,*lcd['window'],front-.5,inside+.5,1.15))
    # Four module supports bear on FR4 around its holes, never on glass.
    for x in (dx-11.65,dx+11.65):
        for y in (8.18,31.98):
            q=q.union(disk(x,y,1.94,inside-.2,pad-.25))
    # Four independent board screws. Keep heads low under battery.
    for x,y in P['holes']:
        q=q.union(disk(x,y,2.12,inside-.2,-t)).cut(disk(x,y,.84,-t-4.7,0))
    for x,y in P['fasteners']:
        q=q.union(disk(x,y,2.77,inside-.25,joint)).cut(disk(x,y,.84,joint-6.3,joint+1))
    # Retaining annulus, front bezel and acoustic tube.
    q=q.union(disk(kx,ky,10.1,inside-.1,stop))
    q=q.cut(disk(kx,ky,8.55,inside,0))
    q=q.cut(disk(kx,ky,key['diameter']/2+.30,front-2,0))
    rim=disk(kx,ky,8.77,front-.2,front+.38).cut(disk(kx,ky,8.15,front-1,front+1))
    q=q.cut(rim)
    q=q.union(disk(mx,my,2.5,inside-.1,-3.40)).cut(disk(mx,my,1.,front-.3,0))
    # Two registration tongues, outside the PCB insertion path.
    for x,y,w,h in [(30,y0+wall+.8,14,1.1),(57,y1-wall-.85,12,1.15)]:
        # Root ties to wall below split, tip sits inside rear rim.
        off=-.55 if y<0 else .55
        q=q.union(rect(x,y+off,w,1.6,inside-.1,seam))
        q=q.union(rect(x,y,w,h,seam-.5,seam+1.4))
    return port_marks(q)


def key_parts():
    cap=disk(kx,ky,key['diameter']/2,front-key['top_over_face'],inside+.30).edges('<Z').fillet(1.05)
    cap=cap.union(disk(kx,ky,8.12,inside,inside+1.1))
    cap=cap.union(disk(kx,ky,1.82,inside+.6,-t-1.70-key['rest_gap']))
    # A separate annular retainer is bonded to the inside of Face after key insertion.
    ring=disk(kx,ky,10.1,stop,stop+1.45).cut(disk(kx,ky,2.10,stop-.5,stop+2))
    return cap,ring


def shell():
    q=cover(False)
    for x,y in P['fasteners']:
        q=q.union(disk(x,y,2.8,joint,rear+.15))
        q=q.cut(disk(x,y,1.2,joint-1,back+1)).cut(disk(x,y,2.2,11.50,back+1))
    # Audio plate can slide on after the PCBA is fastened. Upper clearance open to seam.
    q=q.cut(block(78.38,85,2.35,48.55,seam-1,rear))
    # USB clearance to edge of plug moulding. Open bottom enables straight insertion.
    uy=xy('J2')[1]
    cut=block(-5,1,uy-7.2,uy+7.2,seam-1,5.45).edges('|X and >Z').fillet(1.7)
    q=q.cut(cut)
    # Through-ports for separated light guides. D4 is offset to skirt the cell.
    for x,y in [(48.55,xy('D4')[1]),xy('D5'),xy('D6')]:
        q=q.cut(disk(x,y,1.04,12,back+1))
    # Access for the external response lead and two recessed service buttons.
    q=q.cut(rect(*xy('J5'),6.5,5.,12,back+1,1.8))
    for k in ('SW2','SW3'):
        q=q.cut(disk(*xy(k),1.10,12,back+1))
    # Adhesive mounting bed on the cover. Discontinuous rim, wire exit towards J1.
    bottom=rear-cell['depth']
    for xa,xb,ya,yb in [(bx-1.2,bx,17,38.7),
                         (ex,ex+1.2,by,3.5),(ex,ex+1.2,12,21),(ex,ex+1.2,31,ey),
                         (bx+3,ex-3,y0+wall-.2,by),(bx+3,35.5,ey,ey+1.05)]:
        q=q.union(block(xa,xb,ya,yb,bottom,rear+.2))
    q=q.cut(rect(sx,sy,5.68,6.24,12,back+.7,.8))
    return q


def slider():
    # The model starts at the +X end, as in the EDA assembly.
    x=sx+1
    lever=rect(x,sy,3.86,3.88,4.47,rear-1.0,.42)
    lever=lever.cut(rect(x,sy,2.03,2.08,4,7.32,.17))
    lever=lever.union(rect(x,sy,4.12,8.42,rear-1.53,rear-.23,.64))
    lever=lever.union(rect(x,sy,2.98,5.5,rear-.55,back+1.37,.68).edges('>Z').fillet(.4))
    for v in [-1.1,0,1.1]:
        lever=lever.cut(rect(x,sy+v,2.1,.43,back+1.06,back+1.65,.2))
    return lever


def plate():
    p=block(78.82,x1,2.63,48.27,seam+.22,rear-.24)
    for ref in ('J3','J4'):
        y,z=axes[ref]
        p=p.cut(lateral(78,y,z,5.22,4.))
    y,z=axes['J7']
    p=p.cut(lateral(78,y,z,3.12,4.))
    p=p.cut(lateral(x1-.55,y,z,4.18,2.5))
    return p


def parts():
    cap,ring=key_parts()
    return {'Face':face(),'Back':shell(),'Key':cap,'KeyStop':ring,
            'Slider':slider(),'AudioPlate':plate(),
            'Lens':rect(dx,dy,30,19,front+.05,front+.8,2.1)}
