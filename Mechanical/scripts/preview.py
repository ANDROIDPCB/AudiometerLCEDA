"""Offline design views, not photographs or interference tests.

Run after the CAD export using Python 3.12 with Mitsuba 3.10, numpy, trimesh and
Pillow. The optional EasyEDA OBJ supplies board detail. It is never exported
into a printable part. The OLED artwork is an illustration.
"""
from pathlib import Path
import argparse
import json
import sys
import time

import numpy as np
from PIL import Image, ImageDraw, ImageFont, PngImagePlugin
import trimesh

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT.parent / 'build'
TMP = BUILD / 'mech_view'
if (TMP / 'vendor').is_dir():
    sys.path.insert(0, str(TMP / 'vendor'))
import mitsuba as mi

mi.set_variant('scalar_rgb')
T = mi.ScalarTransform4f
CFG = json.loads((ROOT / 'layout.json').read_text(encoding='utf-8-sig'))


def rgb(c):
    return dict(type='rgb', value=list(c) if isinstance(c, tuple) else c)


def polymer(c, alpha=.33):
    return dict(type='roughplastic', distribution='ggx', int_ior=1.48,
                diffuse_reflectance=rgb(c), alpha=alpha)


def metal(alpha=.24):
    return dict(type='roughconductor', distribution='ggx', material='Al', alpha=alpha)


INK = polymer((.008, .017, .027), .31)
SHELL = polymer((.82, .867, .903), .36)
BLUE = polymer((.018, .042, .072), .36)
TEAL = polymer((.003, .413, .332), .285)
PCB = polymer((.012, .136, .088), .44)
FINISH = {
    'Face': SHELL, 'Back': BLUE, 'Key': TEAL, 'KeyStop': INK,
    'AudioPlate': polymer((.027, .053, .079), .4), 'Slider': TEAL,
    'Lens': dict(type='null'),
    'Battery': metal(.55), 'Screen': polymer((.003, .007, .015), .16),
    'Board': PCB, 'Jacks': INK, 'Hardware': INK, 'Metal': metal(),
    'OLED': polymer((.013, .061, .117), .4),
}
# Additional distances along the exploded axis, never used for CAD export.
MOVES = {
    'Face': (0, 0, -60), 'Lens': (0, 0, -85),
    'Key': (0, 0, -85), 'KeyStop': (18, 12, -30),
    'OLED': (0, 0, -25), 'Screen': (0, 0, -25),
    'AudioPlate': (22, 0, 0), 'Battery': (-6, -1, 39),
    'Back': (0, 0, 84), 'Slider': (-37, 4, 59),
}


def shell_mesh(name, xyz, faces, finish, smooth=False):
    """Keep crisp creases, blending only shallow joins on round CAD edges."""
    xyz = np.asarray(xyz, np.float32)
    faces = np.asarray(faces, np.uint32)
    norms = np.empty((0, 3), np.float32)
    if smooth:
        pts = xyz[faces]
        normal = np.cross(pts[:, 1]-pts[:, 0], pts[:, 2]-pts[:, 0])
        length = np.linalg.norm(normal, axis=1)
        ok = length > 1e-8
        norm = (normal[ok] / length[ok, None]).repeat(3, axis=0)
        xyz = pts[ok].reshape(-1, 3)
        # Merge adjacent face normals only when the tangent error is small.
        _, idx = np.unique(xyz.round(5), axis=0, return_inverse=True)
        idx = idx.ravel()
        order = np.argsort(idx)
        counts = np.bincount(idx)
        starts = np.cumsum(counts) - counts
        norms = norm.copy()
        for n in np.unique(counts):
            if n < 2 or n > 36:
                continue
            ids = order[starts[counts == n, None] + np.arange(n)]
            a = norm[ids]
            avg = (a @ a.transpose(0, 2, 1) > .94).astype(np.float32) @ a
            norms[ids] = avg / np.linalg.norm(avg, axis=-1, keepdims=True)
        faces = np.arange(len(xyz), dtype=np.uint32).reshape(-1, 3)
    obj = mi.Mesh(name, faces, xyz, norms, np.empty((0, 2), np.float32),
                  face_normals=not smooth)
    obj.set_bsdf(mi.load_dict(finish))
    return obj


def board_batches(src):
    """Use material groups from the verified V0.6.1 OBJ only. Skip its flush DS1."""
    if not src.is_file():
        return {}
    vertices, batches, group = [], {}, -1
    for line in src.open('rb'):
        if line.startswith(b'v '):
            vertices.append(line.split()[1:4])
        elif line.startswith(b'usemtl '):
            group += 1
            mat = int(line.split()[1].removeprefix(b'mtl'))
        elif line.startswith(b'f ') and not 549 <= group <= 556:
            tri = [int(k.split(b'/')[0])-1 for k in line.split()[1:4]]
            batches.setdefault(mat, []).append(tri)
    if group != 598 or len(vertices) != 145769:
        raise ValueError('Unexpected board OBJ. Use the V0.6.1 export or --simple.')
    vertices = np.array(vertices, np.float32)
    boards = {}
    for i, faces in batches.items():
        if i == 50:
            shader = PCB
        elif i in {2, 7, 8, 11, 15, 16, 22, 23, 25, 34, 36}:
            shader = metal(.28)
        elif i in {1, 18, 26, 30}:
            shader = polymer((.74, .39, .044), .22)
        elif i in {3, 10, 37, 49}:
            shader = SHELL
        elif i in {20, 21, 38, 39}:
            shader = polymer((.36, .184, .082))
        else:
            shader = INK
        faces = np.array(faces)
        select, local = np.unique(faces, return_inverse=True)
        name = f'eda_{i}'
        boards[name] = shell_mesh(name, vertices[select], local.reshape(-1, 3),
                                  dict(type='twosided', nested=shader), smooth=i == 22)
    return boards


def display(scene, xy, z):
    """A 128 × 64 mock standby screen. All coordinates in active-area pixels."""
    s = 4
    im = Image.new('RGB', (128*s, 64*s), '#071220')
    draw = ImageDraw.Draw(im)
    white = '#effffb'
    font_path = Path('C:/Windows/Fonts/segoeuib.ttf')
    font = (lambda px: ImageFont.truetype(str(font_path), px*s)) if font_path.exists() else (
            lambda px: ImageFont.load_default(px*s))
    draw.text((24, 44), 'AUDIO', font=font(9), fill=white, anchor='lm')
    draw.text((23, 168), 'READY', font=font(16), fill=white, anchor='lm')
    draw.line((24, 88, 488, 88), fill='#649baf', width=2)
    draw.rounded_rectangle((413, 31, 476, 61), radius=5, outline=white, width=4)
    draw.rectangle((480, 40, 485, 52), fill=white)
    for x in range(422, 460, 12):
        draw.rectangle((x, 39, x+7, 53), fill=white)
    for i, h in enumerate((2, 8, 14, 6, 20, 9, 4, 13, 6, 3)):
        x = 333 + i*16
        draw.rounded_rectangle((x, 166-s*h, x+8, 166+s*h), radius=4, fill=white)
    scene['display'] = {
        'type': 'rectangle',
        'to_world': T.translate([*xy, z-.015]) @ T.scale([10.87, -5.43, -1]),
        'bsdf': dict(type='diffuse', reflectance=rgb(.004)),
        'emitter': {'type': 'area', 'radiance': {
            'type': 'bitmap', 'bitmap': mi.Bitmap(np.array(im.transpose(Image.Transpose.FLIP_TOP_BOTTOM))), 'wrap_mode': 'clamp'}},
    }


def mask_on_lens(scene, center, z):
    # Screen-printed dark border on the sheet, purely an appearance study.
    def boundary(w, h, radius):
        corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
        angles = np.arange(4)[:, None] * np.pi/2 + np.linspace(0, np.pi/2, 14)
        arcs = np.stack([np.cos(angles), np.sin(angles)], axis=2)
        pts = np.array(corners)[:, None, :]*(np.array([w,h])/2-radius) + arcs*radius
        return np.column_stack((center+pts.reshape(-1, 2), np.full(56, z+.009)))
    outer = boundary(29.97, 18.97, 2.1)
    inner = boundary(*CFG['display']['window'], 1.15)
    n = len(outer)
    triangles = []
    for a in range(n):
        b = (a+1) % n
        triangles += [[a, a+n, b], [b, a+n, b+n]]
    scene['mask'] = shell_mesh('mask', np.vstack([outer, inner]), triangles,
                               dict(type='twosided', nested=dict(type='diffuse', reflectance=rgb((.015,.024,.031)))))


def battery_label(scene, bounds):
    # Printed rating and protective tape are appearance details, not extra CAD solids.
    x, y, z = bounds[0]
    img = Image.new('RGB', (960, 310), '#edeeea')
    d = ImageDraw.Draw(img)
    ft = Path('C:/Windows/Fonts/segoeuib.ttf')
    font = (lambda size: ImageFont.truetype(str(ft), size)) if ft.exists() else (
            lambda size: ImageFont.load_default(size))
    ink = '#383e43'
    d.text((55, 20), '603450   3.7 V', fill=ink, font=font(84))
    d.line((55, 151, 903, 151), fill=ink, width=3)
    d.text((55, 155), '1200 mAh    4.44 Wh', fill=ink, font=font(81))
    texture = dict(type='bitmap', bitmap=mi.Bitmap(np.array(img.transpose(Image.Transpose.FLIP_TOP_BOTTOM))))
    scene['rating'] = dict(type='rectangle',
        to_world=T.translate([x+17, y+29, z-.02]) @ T.rotate([0,0,1], -90) @ T.scale([14,-4.5,-1]),
        bsdf=dict(type='roughplastic', diffuse_reflectance=texture, alpha=.37))
    scene['tape'] = dict(type='rectangle',
        to_world=T.translate([x+17, y+3.7, z-.025]) @ T.scale([16.9,-2.8,-1]),
        bsdf=polymer((.9, .51, .035), .26))


def parts(scene, stl, ref, explode):
    for name, finish in FINISH.items():
        printable = name in {'Face', 'Back', 'Key', 'KeyStop', 'AudioPlate', 'Slider', 'Lens'}
        if not printable and name in {'Board', 'Hardware', 'Jacks', 'Metal'} and 'eda_50' in scene:
            continue
        src = (stl if printable else ref) / (name+'.stl')
        if not src.exists():
            if printable:
                raise FileNotFoundError(src)
            continue
        obj = trimesh.load(src, process=False)
        delta = MOVES.get(name, (0, 0, 0)) if explode else (0, 0, 0)
        faces = obj.faces
        if name == 'Face':
            # Ink at the bottom of the engraved legends is an optional cosmetic finish.
            p = obj.triangles
            mark = (np.max(abs(p[:, :, 2]-obj.bounds[0, 2]-.36), axis=1) < .001) & (
                p[:, :, 0].min(axis=1) > 69)
            if mark.any():
                scene['paint'] = shell_mesh('paint', obj.vertices+delta, faces[mark], BLUE)
                faces = faces[~mark]
        scene[name] = shell_mesh(name, obj.vertices+delta, faces, finish, True)
        if name == 'Battery' and explode:
            battery_label(scene, obj.bounds+delta)
        if name == 'Lens':
            mask_on_lens(scene, (obj.bounds.mean(axis=0)+delta)[:2],
                         float(obj.bounds[1, 2])+delta[2])
        if name == 'Screen':
            display(scene, CFG['display']['center'], float(obj.bounds[0, 2])+delta[2])


def studio(exploded, width):
    if exploded:
        target = np.array([42., 26., 3.5])
        direction = np.array([.49, .93, -.55])
        up = np.array([-.49, -.93, -1.98])
        span, ratio, dist = 156, .62, 855
        floor_z = 103
    else:
        target = np.array([43., 25.5, 1.7])
        direction = np.array([.652, .51, -.988])
        up = np.array([-.04, -1., 0.])
        span, ratio, dist = 137, 1.213, 378
        floor_z = CFG['rear_z']+1.41
    origin = target + dist*direction/np.linalg.norm(direction)
    h = round(width/ratio)
    s = {
        'type': 'scene',
        'integrator': dict(type='path', max_depth=8, rr_depth=5),
        'camera': {
            'type': 'perspective', 'near_clip': 1., 'far_clip': 3000.,
            'to_world': T.look_at(origin=origin, target=target, up=up),
            'fov_axis': 'x', 'fov': np.rad2deg(2*np.arctan(.5*span/dist)),
            'film': {'type': 'hdrfilm', 'width': width, 'height': h,
                     'rfilter': {'type': 'gaussian', 'stddev': .47}},
            'sampler': dict(type='independent', sample_count=1),
        },
        'environment': dict(type='constant', radiance=rgb((.281, .3, .327))),
        'base': {'type': 'rectangle',
                 'to_world': T.translate([0, 0, floor_z]) @ T.scale([2000, -2000, -1]),
                 'bsdf': dict(type='diffuse', reflectance=rgb((.314, .390, .448)))},
    }
    def softbox(name, position, wh, color):
        s[name] = {'type': 'rectangle',
                   'to_world': T.look_at(origin=position, target=target, up=[0, 1, 0]) @
                               T.scale([wh[0]/2, wh[1]/2, 1]),
                   'emitter': dict(type='area', radiance=rgb(color))}
    softbox('soft', [-162, 63, -165], (131, 235), (6.56, 6.42, 6.21))
    softbox('rim', [77, -140, -123], (208, 140), (2.85, 3.05, 3.2))
    softbox('bounce', [236, -30, -24], (118, 145), (1.9, 2.1, 2.4))
    if exploded:
        softbox('high', [22,-447,-210], (610, 280), (.88,.97,1.1))
    return s


def denoise(img, spp):
    """Low-frequency Monte Carlo noise reduction. Attenuate weights at sharp edges."""
    # The underlying input is the in-memory radiance estimate, before saving the figure.
    for stride, sigma in [(1, .39), (2, .19), (3, .11)]:
        y = img @ np.array([.222, .698, .080], dtype=np.float32)
        scale = np.maximum(.008, sigma/np.sqrt(float(spp))*(.82 + .48*y))
        total = np.ones_like(y)
        value = img.copy()
        for i, j in [(-1,0), (0,1), (1,0), (0,-1), (-1,-1), (1,1), (-1,1), (1,-1)]:
            sx = slice(max(i,0)*stride, min(i,0)*stride or None)
            sy = slice(max(j,0)*stride, min(j,0)*stride or None)
            tx = slice(max(-i,0)*stride, min(-i,0)*stride or None)
            ty = slice(max(-j,0)*stride, min(-j,0)*stride or None)
            dw = (y[sy,sx]-y[ty,tx])/scale[sy,sx]
            wt = (.84 if i*j else 1.) * np.exp(-.5*dw*dw)
            total[sy,sx] += wt
            value[sy,sx] += img[ty,tx]*wt[...,None]
        img = value/total[...,None]
    return img


def render(args):
    data = {} if args.simple else board_batches(BUILD / 'v061' / 'mesh.obj')
    args.out.mkdir(exist_ok=True, parents=True)
    for exploded, filename in ((False, 'Pocket'), (True, 'Exploded')):
        if args.view not in {'both', filename.lower()}:
            continue
        start = time.perf_counter()
        scene = studio(exploded, args.width or (1380 if exploded else 2000))
        scene.update(data)
        parts(scene, args.stl, args.ref, exploded)
        scene = mi.load_dict(scene)
        print('Rendering', filename, args.spp, 'spp', flush=True)
        radiance = mi.render(scene, spp=args.spp, seed=21)
        pixels = np.array(radiance)
        # Soft rolloff for specular peaks, then linear RGB to sRGB.
        x = np.maximum(0., pixels * 1.19)
        k = np.maximum(0., x-.76)
        x = np.minimum(x, .76)+k/(1+k/.24)
        x = np.where(x < .0031308, 12.92*x, 1.055*x**(1/2.4)-.055)
        x = denoise(x, args.spp)
        img = Image.fromarray(np.uint8(np.clip(x*255+.5, 0, 255)))
        meta = PngImagePlugin.PngInfo()
        meta.add_text('Description', 'Pocket M0.1 CAD visualization; simulated OLED; not a photograph.')
        img.save(args.out / (filename+'.png'), pnginfo=meta)
        print(filename, img.size, 'seconds', round(time.perf_counter()-start, 2), flush=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--stl', type=Path, default=ROOT/'STL')
    p.add_argument('--ref', type=Path, default=BUILD/'mech'/'visual')
    p.add_argument('--out', type=Path, default=ROOT/'Images')
    p.add_argument('--simple', action='store_true', help='Use simplified board from CAD exports')
    p.add_argument('--view', choices=['both', 'pocket', 'exploded'], default='both')
    p.add_argument('--width', type=int, default=0)
    p.add_argument('--spp', type=int, default=144)
    render(p.parse_args())
