"""Downloads the CC0 materials and skies and shrinks them for the page. Usage: python3 -I scripts/textures.py <work folder>
Sources: ambientCG and Poly Haven, both CC0 1.0 (free for any use, no credit required)."""
import io, json, os, subprocess, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
W = os.path.abspath(sys.argv[1]); OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets'); os.makedirs(W, exist_ok=True)
A = {'travertine': 'Travertine009', 'silver': 'Travertine007', 'granite': 'Granite002B', 'greystone': 'Granite005B', 'bluestone': 'Concrete030', 'sandstone': 'Concrete047A', 'porcelain': 'Concrete034', 'aggregate': 'Concrete049', 'grass': 'Grass005', 'cladding': 'WoodSiding008'}
P = {'render': 'painted_plaster_wall', 'redbrick': 'large_red_bricks', 'darkbrick': 'brick_wall_10', 'boards': 'white_planks_clean', 'metal': 'corrugated_iron_02', 'rooftile': 'grey_roof_01', 'terracotta': 'clay_roof_tiles_02', 'timber': 'oak_veneer_01', 'floor': 'wood_floor_deck', 'soil': 'brown_mud', 'gravel': 'gravel_floor_02'}
S = {'day': 'kloofendal_48d_partly_cloudy_puresky', 'evening': 'belfast_sunset_puresky'}
SMALL = {'soil', 'gravel', 'floor', 'porcelain', 'bluestone', 'sandstone', 'render', 'silver'}
GAIN = {'greystone': (0.5, 0.54, 0.5), 'render': (1.42, 1.47, 1.45), 'boards': (1.3, 1.42, 1.48), 'grass': (0.88, 0.72, 0.95), 'porcelain': (1.05, 1.03, 0.99), 'soil': (2.0, 1.8, 1.6), 'floor': (0.8, 1.0, 1.35), 'gravel': (1.05, 1.03, 1.0), 'timber': (1.0, 1.0, 1.0), 'travertine': (0.96, 0.96, 0.96)} # evens out the scans so they sit together
def get(url, f):
    f = os.path.join(W, f)
    if not os.path.exists(f) or os.path.getsize(f) < 1000: subprocess.run(['curl', '-sfL', '-m', '100', '-o', f, url], check=True)
    return f
def save(im, name, size, q): im.resize(size, Image.LANCZOS).save(os.path.join(OUT, name + '.webp'), quality=q, method=6)
def maps(n, c, g, r):
    c = Image.merge('RGB', [b.point(lambda v, k=k: min(255, int(v * k))) for b, k in zip(c.convert('RGB').split(), GAIN.get(n, (1, 1, 1)))])
    s = 640 if n in SMALL else 1024
    if n != 'floor': save(c.convert('RGB'), n + '-c', (s, s), 74) # floors use the oak colour on these board bumps
    save(g.convert('RGB'), n + '-n', (s * 5 // 8, s * 5 // 8), 72); save(r.convert('L').convert('RGB'), n + '-r', (320, 320), 60)
def acg(x):
    n, i = x; z = zipfile.ZipFile(get(f'https://ambientcg.com/get?file={i}_1K-JPG.zip', i + '.zip')); o = lambda k: Image.open(io.BytesIO(z.read(next(m for m in z.namelist() if m.endswith(k + '.jpg')))))
    maps(n, o('_Color'), o('_NormalGL'), o('_Roughness'))
    d = json.loads(subprocess.run(['curl', '-s', f'https://ambientcg.com/api/v2/full_json?id={i}&include=dimensionsData'], capture_output=True).stdout)['foundAssets'][0]
    return n, i, d.get('dimensionX'), d.get('dimensionY')
def ph(x):
    n, i = x; j = json.load(open(get(f'https://api.polyhaven.com/files/{i}', i + '.json'))); o = lambda *k: Image.open(get(next(j[m]['1k']['jpg']['url'] for m in k if m in j), f'{i}-{k[0]}.jpg'))
    maps(n, o('Diffuse', 'diff'), o('nor_gl'), o('Rough', 'rough')); d = json.load(open(get(f'https://api.polyhaven.com/info/{i}', i + '-info.json')))
    return n, i, d.get('dimensions'), ''
def sky(x):
    n, i = x; save(Image.open(get(f'https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/{i}.jpg', i + '.jpg')).convert('RGB'), 'sky-' + n, (2048, 1024), 78); return n, i, '', ''
Image.MAX_IMAGE_PIXELS = None
with ThreadPoolExecutor(6) as e:
    for r in [*e.map(acg, A.items()), *e.map(ph, P.items()), *e.map(sky, S.items())]: print(*r)
