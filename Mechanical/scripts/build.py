"""Export original CAD and separate fit proxies. Run with Python 3.12."""
import json
import cadquery as cq
from basis import ROOT, REPO, check
from pocket import parts
from fixtures import fixtures

VIS = REPO / 'build/mech/visual'
COLORS = {'Face':'#e9ede9','Back':'#1e3444','AudioPlate':'#2f495b','Key':'#05aea3',
          'KeyStop':'#456570','Slider':'#1fb8af','Lens':'#253a45'}


def export():
    print(check())
    for folder in (ROOT/'STL',ROOT/'STEP',VIS):
        folder.mkdir(exist_ok=True,parents=True)
    items = parts()
    assembly = cq.Assembly(name='Pocket')
    for name, obj in items.items():
        shape = obj.val()
        print(name, len(shape.Solids()), round(shape.Volume(),2),flush=True)
        assert shape.isValid() and len(shape.Solids()) == 1
        shape=shape.Solids()[0]
        assembly.add(shape,name=name,color=cq.Color(*[int(COLORS[name][i:i+2],16)/255 for i in (1,3,5)]))
        shape.exportStep(str(ROOT/'STEP'/f'{name}.step'))
        shape.exportStl(str(ROOT/'STL'/f'{name}.stl'),tolerance=.015,angularTolerance=.10,relative=False)
    assembly.export(str(ROOT/'Pocket.step'))
    for name, shape in fixtures().items():
        assert shape.isValid(), name
        shape.exportStl(str(VIS/f'{name}.stl'),tolerance=.022,angularTolerance=.10,relative=False)
        color={'Board':(.08,.44,.34),'Screen':(.06,.11,.14),'Battery':(.87,.76,.52),
               'Metal':(.72,.75,.79),'OLED':(.1,.18,.27)}.get(name,(.21,.23,.24))
        assembly.add(shape,name='REF_'+name,color=cq.Color(*color))
    assembly.export(str(ROOT/'PocketFit.step'))
    (ROOT/'colors.json').write_text(json.dumps(COLORS,indent=2)+'\n',encoding='utf-8')


if __name__=='__main__':
    export()
