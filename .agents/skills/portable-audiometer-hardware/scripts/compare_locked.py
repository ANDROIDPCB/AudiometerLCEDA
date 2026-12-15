#!/usr/bin/env python3
"""Compare explicit JSON pointers in actual normalized before/after EDA snapshots."""
import argparse,json,sys
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('before');p.add_argument('after');p.add_argument('locks');a=p.parse_args()
def read(path):
    with open(path,encoding='utf-8') as f:return json.load(f)
def ptr(doc,path):
    if not isinstance(path,str) or not path.startswith('/'):
        raise ValueError('expected non-root JSON pointer')
    for raw in path.split('/')[1:]:
        k=raw.replace('~1','/').replace('~0','~')
        if isinstance(doc,list):
            if not k.isdigit():raise KeyError(k)
            doc=doc[int(k)]
        elif isinstance(doc,dict):doc=doc[k]
        else:raise KeyError(k)
    return doc
try:
    b,c,locks=map(read,[a.before,a.after,a.locks])
    if not isinstance(locks,list) or not locks:raise ValueError('nonempty locks array required')
    out=[]
    for lock in locks:
        try:
            x,y=ptr(b,lock),ptr(c,lock)
            # serialize to distinguish bool from numeric values; normalize numbers upstream
            ok=json.dumps(x,sort_keys=True)==json.dumps(y,sort_keys=True)
            out.append({'path':lock,'pass':ok,'reason':'unchanged' if ok else 'changed'})
        except (KeyError,IndexError,ValueError,TypeError):out.append({'path':lock,'pass':False,'reason':'missing or invalid pointer'})
    ok=all(r['pass'] for r in out)
    print(json.dumps({'pass':ok,'checks':out,'scope':'normalized snapshot comparison only'},indent=2));sys.exit(0 if ok else 1)
except (OSError,ValueError,TypeError) as e:
    print(json.dumps({'pass':False,'error':str(e)}));sys.exit(2)
