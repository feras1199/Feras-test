# Checks dist/test.ifc (written by npm test) with IfcOpenShell: python3 tests/check_ifc.py  (needs ifcopenshell numpy)
import json, sys, ifcopenshell, ifcopenshell.validate, ifcopenshell.geom, ifcopenshell.util.shape as S
d = sys.argv[1] if len(sys.argv) > 1 else 'dist'
f = ifcopenshell.open(d + '/test.ifc'); want = json.load(open(d + '/test-ifc.json'))
log = ifcopenshell.validate.json_logger(); ifcopenshell.validate.validate(f, log, express_rules=True)
print('schema', f.schema, 'problems', len(log.statements)); [print('  ', str(x.get('message'))[:220]) for x in log.statements[:6]]
g = ifcopenshell.geom.settings(); shape = lambda e: ifcopenshell.geom.create_shape(g, e).geometry
bad = 0
def ok(n, a, b, tol):
    global bad; good = abs(a - b) <= tol; bad += not good; print('ok  ' if good else 'FAIL', n, round(a, 3), 'expected', round(b, 3))
ok('rooms', len(f.by_type('IfcSpace')), want['rooms'], 0); ok('windows', len(f.by_type('IfcWindow')), want['windows'], 0)
ok('house walls', len([w for w in f.by_type('IfcWall') if w.Tag.startswith('h-')]), want['walls'], 0)
fl = [x for x in f.by_type('IfcSlab') if x.Tag == 'h-floor'][0]; ok('floor volume m3', S.get_volume(shape(fl)), want['floor'] * .1, .01)
t = [x for x in f.by_type('IfcCovering') if x.Tag == 'main-tile'][0]; ok('paving volume m3', S.get_volume(shape(t)), want['paving'] * .03, .01)
fails = 0
for e in f.by_type('IfcElement'):
    if e.Representation:
        try: shape(e)
        except Exception as x: fails += 1; print('  no geometry', e.is_a(), e.Tag, x)
ok('elements without geometry', fails, 0, 0)
sys.exit(1 if bad or log.statements else 0)
