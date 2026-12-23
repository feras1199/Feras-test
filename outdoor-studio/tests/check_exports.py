# Opens the files saved by browser.cjs with other software: python3 tests/check_exports.py dist/check  (needs ezdxf openpyxl pypdf)
import ezdxf,openpyxl,json,sys,io
from ezdxf import bbox
from pypdf import PdfReader
d=sys.argv[1]
p=json.load(open(d+'/test.json'))
doc=ezdxf.readfile(d+'/test.dxf');a=doc.audit();m=doc.modelspace()
print('dxf audit errors',len(a.errors),'fixes',len(a.fixes))
o=m.query('POLYLINE[layer=="OUTLINE"]').first;b=[v.dxf.location for v in o.vertices]
print('outline',max(v.x for v in b)-min(v.x for v in b),max(v.y for v in b)-min(v.y for v in b))
from collections import Counter
print(Counter(e.dxf.layer for e in m))
def area(e):
  v=[q.dxf.location for q in e.vertices];return abs(sum(v[i-1].x*v[i].y-v[i].x*v[i-1].y for i in range(len(v))))/2
print('pool m2',area(m.query('POLYLINE[layer=="POOL"]').first)/1e6)
r=PdfReader(d+'/test.pdf');print('pdf',len(r.pages),[round(float(x)/72*25.4,1) for x in r.pages[0].mediabox[2:]]);t=[q.extract_text() for q in r.pages]
print([('PRELIMINARY' in x) for x in t],'12000' in t[0],'8000' in t[0])
for do in(False,True):
  w=openpyxl.load_workbook(d+'/test.xlsx',data_only=do);print(w.sheetnames)
  for row in w['Quantities'].iter_rows(min_row=4,values_only=True):
    if do: print([x if not isinstance(x,float) else round(x,3) for x in row[:8]])
s=w['Offcut plan'];print('stock tiles',len({q[0] for q in s.iter_rows(min_row=2,values_only=True)}),'cuts',sum(q[3] for q in w['Cutting list'].iter_rows(min_row=2,values_only=True)))
