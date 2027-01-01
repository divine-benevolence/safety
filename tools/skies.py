"""Makes the photographs behind the machines from open satellite data.

    pip install numpy opencv-python-headless pillow rasterio h5py
    python3 tools/skies.py day|evening|night     clouds from Sentinel-2, with a second picture of how high they are
    python3 tools/skies.py earth                 the Bahamas and 2,450 km around them, from GOES-16
    python3 tools/skies.py valley                the Parvati valley: Sentinel-2 over the Copernicus heights

Nothing is painted. The colours are brought into the range of a screen, the edges of the cloud pictures are blended so that
they repeat without a seam, and GOES-16, which has no green sensor, gets its green from blue, red and near infrared.
"""
import concurrent.futures as cf, os, re, sys, time, urllib.request, zlib
import numpy as np, cv2
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'tex')
S2 = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'
GOES = 'https://noaa-goes16.s3.amazonaws.com/'
DEM = 'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{0}_DEM/Copernicus_DSM_COG_10_{0}_DEM.tif'
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MERGE_CONSECUTIVE_RANGES='YES')


def get(url, first=None, last=None):
    for k in range(4):
        try:
            head = {} if first is None else {'Range': f'bytes={first}-{last}'}
            return urllib.request.urlopen(urllib.request.Request(url, headers=head), timeout=60).read()
        except OSError:
            if k == 3: raise
            time.sleep(2)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(x, s):
    if s <= 8: return cv2.GaussianBlur(x, (0, 0), s)
    small = cv2.resize(x, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA)
    return cv2.resize(cv2.GaussianBlur(small, (0, 0), s / 4), x.shape[::-1], interpolation=cv2.INTER_CUBIC)


def save(name, x, quality):
    path = os.path.join(OUT, name + '.webp')
    Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype('u1')).save(path, quality=quality, method=5)
    print(name, x.shape, os.path.getsize(path) // 1000, 'kB')


def bands(scene, **how):
    """red, green and blue of one Sentinel-2 picture, as the share of the light that came back"""
    import rasterio
    def one(b):
        with rasterio.open('/vsicurl/' + S2 + scene + b + '.tif') as d: return d.read(1, **how), d.transform, d.crs
    with cf.ThreadPoolExecutor(3) as ex: r = list(ex.map(one, ['B04', 'B03', 'B02']))
    return np.stack([q[0] for q in r], -1).astype('f4') / 1e4, r[0][1], r[0][2]


# ── clouds ──
SKIES = {  # the picture, where to cut 82 km out of its 110 (in 20 m pixels), how well to keep it
    'day': ('18/R/UN/2023/1/S2B_18RUN_20230107_0_L2A/', 0, 0, 76),          # the Great Bahama Bank
    'evening': ('32/V/KN/2023/1/S2B_32VKN_20230126_0_L2A/', 0, 0, 78),      # off Bergen, the Sun 10 degrees high
    'night': ('32/K/PG/2023/7/S2B_32KPG_20230719_0_L2A/', 900, 900, 72),    # altocumulus off Namibia
}


def clouds(name):
    scene, x0, y0, quality = SKIES[name]; N = 4096
    a = bands(scene, out_shape=(5490, 5490))[0][y0:y0 + N, x0:x0 + N]
    if name == 'day':
        a = a * 1.18; white = smooth(.25, .6, a.min(-1) / (a.max(-1) + 1e-4)); m = smooth(.10, .42, a[..., 0]) * white
        a -= (1 - m)[..., None] * np.array([.006, .008, .014], 'f4')
    elif name == 'evening':
        land = smooth(2300, 3300, np.arange(N, dtype='f4'))[None, :]
        m = smooth(.10, .34, blur(a[..., 0], 1.5)) * (1 - land); a = a * 1.25 - np.array([.035, .045, .075], 'f4') * (1 - m[..., None] * .5)
    else:
        a = (a - np.array([.028, .036, .048], 'f4')) * 1.75; m = smooth(.10, .5, a[..., 0]); grey = a.mean(-1, keepdims=True); a = grey + (a - grey) * .6
    a = np.clip(a, 0, 1.25).astype('f4'); m = m.astype('f4'); light = a.mean(-1)
    # how high: wide clouds are tall clouds, and the bright parts of a cloud stand above its dark ones
    dome, body, big = (np.clip(blur(m, s) * k, 0, 1) for s, k in ((7, 1), (22, 1.25), (60, 1.15)))
    h = dome ** .8 * (.20 + .42 * body ** 1.5 + .38 * big ** 1.5) + blur(light - blur(light, 26), 3) * (.30 if name == 'evening' else .55) * dome
    h = np.clip(blur(h.astype('f4'), 3.2), 0, 1); rgb = np.clip(a / 1.25, 0, 1) ** (1 / 2.2)
    if name == 'night':  # the cover thins out to one side: even it, or the tiles would show
        def even(x, p, e):
            l = cv2.resize(cv2.GaussianBlur(cv2.resize(x if x.ndim == 2 else x.mean(-1), (256, 256), interpolation=cv2.INTER_AREA), (0, 0), 26), (N, N))
            k = (l.mean() / (l + e)) ** p; return np.clip(x * (k if x.ndim == 2 else k[..., None]), 0, 1)
        rgb, h = even(rgb, .75, 0), even(h, .5, .05)
    x = np.dstack([rgb, h]).astype('f4')
    for _ in range(2): x = np.transpose(wrap(x), (1, 0, 2))
    save('sky-' + name, x[..., :3], quality); save(f'sky-{name}-h', cv2.resize(x[..., 3], (x.shape[1] // 2, x.shape[0] // 2), interpolation=cv2.INTER_AREA), 86)


def wrap(x, V=640):
    """lets the right edge run into the left one; where both have something, the cloud wins over the sea"""
    N = x.shape[1] - V; A, B = x[:, N:], x[:, :V]; t = np.linspace(0, 1, V, dtype='f4')[None, :, None]; e = np.sin(t * np.pi)
    la, lb = (cv2.GaussianBlur(q[..., :3].mean(-1) + q[..., 3] * .6, (0, 0), 5)[..., None] for q in (A, B))
    w = np.clip((t - .5) * (1.3 + 2.2 * (1 - e)) + .5 + (lb - la) * 1.5 * e, 0, 1); w = np.where(t < .02, 0, np.where(t > .98, 1, w)).astype('f4')
    w = cv2.GaussianBlur(w[..., 0], (0, 0), 3)[..., None]; o = x[:, :N].copy(); o[:, :V] = A * (1 - w) + B * w; return o


# ── the Earth ──
R0, R1, C0, C1 = 520, 2380, 1500, 3850  # the part of the full disk that is needed, in its 2 km pixels


def goes(band, day='2024/100/15'):
    """one band of 9 April 2024, 15:00 UTC. Only the needed blocks of the file are fetched."""
    import h5py, io
    k = {1: 2, 2: 4, 3: 2}[band]; key = re.search('<Key>(.*?)</Key>', get(GOES + f'?list-type=2&prefix=ABI-L1b-RadF/{day}/OR_ABI-L1b-RadF-M6C{band:02d}&max-keys=1').decode()).group(1); url = GOES + key
    class Far(io.RawIOBase):
        def __init__(s): s.p, s.c = 0, {}; s.n = int(urllib.request.urlopen(urllib.request.Request(url, method='HEAD')).headers['Content-Length'])
        def readable(s): return True
        def seekable(s): return True
        def tell(s): return s.p
        def seek(s, o, w=0): s.p = (0, s.p, s.n)[w] + o; return s.p
        def readinto(s, b):
            n = min(len(b), s.n - s.p); o = 0
            while o < n:
                i, f = divmod(s.p + o, 65536)
                if i not in s.c: s.c[i] = get(url, i * 65536, min(s.n, (i + 1) * 65536) - 1)
                d = s.c[i][f:f + n - o]; b[o:o + len(d)] = d; o += len(d)
            s.p += max(n, 0); return max(n, 0)
    f = h5py.File(Far(), 'r'); d = f['Rad']; ch = d.chunks; out = np.zeros(((R1 - R0) * k, (C1 - C0) * k), 'i2'); want = []
    for a in range(R0 * k // ch[0], (R1 * k - 1) // ch[0] + 1):
        for b in range(C0 * k // ch[1], (C1 * k - 1) // ch[1] + 1): i = d.id.get_chunk_info_by_coord((a * ch[0], b * ch[1])); want.append((i.byte_offset, i.size, a, b))
    groups = []
    for w in sorted(want):
        if groups and w[0] - sum(groups[-1][-1][:2]) < 65536 and sum(w[:2]) - groups[-1][0][0] < 2 << 20: groups[-1].append(w)
        else: groups.append([w])
    def fetch(g):
        raw = get(url, g[0][0], sum(g[-1][:2]) - 1)
        for o, z, a, b in g:
            x = np.frombuffer(zlib.decompress(raw[o - g[0][0]:][:z]), 'u1'); x = (x.reshape(2, -1).T.copy() if d.shuffle else x).tobytes(); x = np.frombuffer(x, '<i2').reshape(ch)
            y, q = a * ch[0] - R0 * k, b * ch[1] - C0 * k; ys, xs, ye, xe = max(0, y), max(0, q), min(out.shape[0], y + ch[0]), min(out.shape[1], q + ch[1]); out[ys:ye, xs:xe] = x[ys - y:ye - y, xs - q:xe - q]
    with cf.ThreadPoolExecutor(12) as ex: list(ex.map(fetch, groups))
    return np.clip((out.astype('f4') * float(d.attrs['scale_factor'][0]) + float(d.attrs['add_offset'][0])) * float(f['kappa0'][()]), 0, 1.3)


def earth(N=4096, far=2450., K=650.):
    b, r, v = (goes(c) for c in (1, 2, 3))
    # the picture is a disc around 24.5 N, 76 W. Distance from its middle goes as d / (d + K), so the middle is the finest.
    y, x = np.mgrid[0:N, 0:N].astype('f4'); u, w = (x + .5) / N * 2 - 1, 1 - (y + .5) / N * 2; rho = np.minimum(np.hypot(u, w), 1); az = np.arctan2(u, w); q = rho * far / (far + K); c = K * q / (1 - q) / 6371.
    la0, lo0 = np.radians(24.5), np.radians(-76.); lat = np.arcsin(np.sin(la0) * np.cos(c) + np.cos(la0) * np.sin(c) * np.cos(az)); lon = lo0 + np.arctan2(np.sin(az) * np.sin(c) * np.cos(la0), np.cos(c) - np.sin(la0) * np.sin(lat))
    # from there to the angles under which the satellite, 42,164 km from the middle of the Earth, saw it
    a, p, H = 6378.137, 6356.75231414, 42164.16; pc = np.arctan((p / a) ** 2 * np.tan(lat)); rc = p / np.sqrt(1 - (1 - (p / a) ** 2) * np.cos(pc) ** 2); dl = lon - np.radians(-75.)
    sx, sy, sz = H - rc * np.cos(pc) * np.cos(dl), -rc * np.cos(pc) * np.sin(dl), rc * np.sin(pc); ya = np.arctan(sz / sx); xa = np.arcsin(-sy / np.sqrt(sx * sx + sy * sy + sz * sz)); x2, y2 = (xa + .151844) / 5.6e-5, (.151844 - ya) / 5.6e-5
    at = lambda im, k: cv2.remap(im, ((x2 + .5) * k - .5 - C0 * k).astype('f4'), ((y2 + .5) * k - .5 - R0 * k).astype('f4'), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    low = cv2.resize(cv2.resize(r, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), r.shape[::-1]); R, B, V = at(r, 4), at(b, 2), at(v, 2); k = np.clip((R + .02) / (at(low, 4) + .02), .5, 2); B *= k; V *= k
    # take out the slant of the Sun and the blue of the air
    dec, h0 = np.radians(7.6), np.radians((15.05 - 12) * 15 - .4); mu = np.clip(np.sin(lat) * np.sin(dec) + np.cos(lat) * np.cos(dec) * np.cos(lon + h0), .15, 1); mv = np.sqrt(1 - np.clip(np.hypot(xa, ya) / .1518, 0, .97) ** 2); cloud = np.clip((R - .1) / .35, 0, 1)
    for A, tau in ((R, .045), (V, .016), (B, .19)): A -= tau * .75 * .95 / (4 * mv) * (1 - cloud * .6) * .92; A /= mu
    G = .45 * R + .10 * V + .45 * B; rgb = np.clip(np.stack([R, G, B], -1), 0, 1.1); l = rgb.mean(-1, keepdims=True); R, G, B = np.moveaxis(np.clip(l + (rgb - l) * 1.12, 0, 1.1), -1, 0)
    c = smooth(.10, .42, R); dark = 1 - c; R, G, B = R - .018 * dark, G - .030 * dark, B - .052 * dark
    shallow = smooth(.045, .15, B - R) * dark; G = G + shallow * (np.maximum(B * .86, G) - G); B = B * (1 - .10 * shallow); deep = (1 - shallow) * dark * smooth(0, .03, B - R); R, G = R * (1 - .55 * deep), G * (1 - .28 * deep)
    o = np.clip(np.stack([R, G, B], -1) / 1.1, 0, 1) ** (1 / 2.2); o[np.hypot(x - N / 2, y - N / 2) > N / 2 * 1.012] = (.24, .31, .43); save('earth-orbit', o, 76)


# ── the valley ──
def valley(x0=728500., y0=3557500., size=36000):
    import rasterio
    from rasterio.transform import from_origin
    from rasterio.vrt import WarpedVRT
    from rasterio.windows import Window
    n, _, crs = bands('43/S/GR/2022/10/S2B_43SGR_20221026_0_L2A/', window=Window((x0 - 699960) / 10, (3600000 - y0) / 10, size // 10, size // 10)); old = np.asarray(Image.open(os.path.join(OUT, 'valley.webp')).convert('RGB')).astype('f4')
    lo, hi = cv2.resize(n, (2048, 2048), interpolation=cv2.INTER_AREA), cv2.resize(n, (4096, 4096), interpolation=cv2.INTER_CUBIC); out = np.zeros_like(hi); t = np.linspace(0, 1, 400)
    for c in range(3): out[..., c] = np.interp(hi[..., c], np.quantile(lo[..., c], t) + np.arange(400) * 1e-7, np.quantile(old[..., c], t))  # graded like the picture that is there
    out += (out - cv2.GaussianBlur(out, (0, 0), 1.1)) * .55; save('valley', out / 255, 70); M = 1152; h = None
    for tile in ('N31_00_E077_00', 'N32_00_E077_00'):
        with rasterio.open('/vsicurl/' + DEM.format(tile)) as d, WarpedVRT(d, crs=crs, transform=from_origin(x0, y0, size / M, size / M), width=M, height=M, resampling=rasterio.enums.Resampling.cubic, nodata=-9999) as v: q = v.read(1); h = q if h is None else np.where(h > -100, h, q)
    q = np.clip((h - 1000) * 10 + .5, 0, 65535).astype('u2'); Image.fromarray(np.stack([q >> 8, q & 255, q * 0], -1).astype('u1')).save(os.path.join(OUT, 'valley-height.png'), optimize=True)


if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else ''
    if what in SKIES: clouds(what)
    elif what in ('earth', 'valley'): globals()[what]()
    else: print(__doc__)
