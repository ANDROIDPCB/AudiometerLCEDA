"""Reduced, independently dimensioned installation envelopes. Not manufacturing models."""
from pocket import *


def compound(items):
    return cq.Compound.makeCompound([item.val() for item in items])


def fixtures():
    pcb=block(0,bw,0,bh,-t,0)
    for x,y in P['holes']:
        pcb=pcb.cut(disk(x,y,1.1049,-3,1))
    display=rect(dx,20.08,*lcd['outside_xy'],pad,pad+1)
    for x in (dx-11.65,dx+11.65):
        for y in (8.18,31.98):
            display=display.cut(disk(x,y,1.25,-15,0))
    oled=compound([display,rect(dx,7.62,10.2,2.5,pad+1,-t),
                   rect(dx,23.5,22,14,pad+1,pad+2.3)])
    screen=rect(dx,19.5,26.3,16.90,glass,pad,.38)
    battery=rect((bx+ex)/2,(by+ey)/2,*cell['nominal_xyz'][:2],
                 rear-cell['adhesive']-cell['nominal_xyz'][2],rear-cell['adhesive'],1.35)
    audio=[]; metal=[]
    for ref in ('J3','J4','J7'):
        y,z=axes[ref]
        if ref!='J7':
            audio.append(block(54.275,78.68,y-6.5,y+9.3,0,12.60,.65))
            # Thread core and retaining hardware mounted on the OUTSIDE of the side plate.
            neck=lateral(78.68,y,z,4.78,8.69)
            nut=cq.Workplane('YZ',origin=(x1+.39,y,z)).polygon(6,13.856).extrude(2.18)
            nut=nut.union(lateral(x1,y,z,6.71,.4))
            metal.append(neck.union(nut).cut(lateral(78,y,z,3.23,11)))
        else:
            audio.append(block(67.38,78.68,23.42,29.42,0,5.67,.3)
                         .union(lateral(78.5,y,z,2.49,2.88)).cut(lateral(78,y,z,1.8,5)))
    radio=block(17.416,35.416,33.394,58.895,0,1.0)
    board=compound([pcb,radio])
    metal.append(block(17.44,35.39,33.52,52.3,1,3.1,.48))
    metal.append(block(-.224,7.08,31.04,39.98,.05,3.25).edges('|X').fillet(1.41)
                 .cut(block(-1,5,31.37,39.65,.37,2.93).edges('|X').fillet(1.18)))
    hw=[block(.64,8.55,9.37,13.88,0,6),block(36.94,44.85,47.08,51.59,0,6),
        block(47.29,53.19,4.93,9.43,0,6),rect(mx,48.26,3.,4.,-t-1.15,-t),
        rect(sx,sy,8.8,3.9,0,3.9),rect(sx+1,sy,1.5,1.5,3.9,6.9)]
    for ref in ('SW2','SW3','SW4'):
        x,y=xy(ref)
        if ref=='SW4':
            hw.extend([rect(x,y,5.1,5.1,-t-1.2,-t,.45),disk(x,y,1,-t-1.7,-t-1.2)])
        else:
            hw.extend([rect(x,y,5.1,5.1,0,1.2,.45),disk(x,y,1,1.2,1.7)])
    for ref in ('D4','D5','D6'):
        hw.append(rect(*xy(ref),1.6,1.1,0,.82))
    return dict(Board=board,OLED=oled,Screen=screen.val(),Battery=battery.val(),
                Jacks=compound(audio),Hardware=compound(hw),Metal=compound(metal))
