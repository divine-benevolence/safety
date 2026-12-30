"""python3 tools/fetch.py NAME ...   downloads models named in machines.json into work/glb, from Objaverse.
Look at the licence of a model on Sketchfab before you use it, and add its author to assets/js/credits.js."""
import gzip, json, os, sys, urllib.request
B = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/'
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
os.makedirs(R + '/work/glb', exist_ok=True)
M = json.load(open(R + '/tools/machines.json'))
index = R + '/work/object-paths.json.gz'
if not os.path.exists(index): urllib.request.urlretrieve(B + 'object-paths.json.gz', index)
paths = json.load(gzip.open(index))
for k in sys.argv[1:] or M:
    uid = M[k].get('uid')
    if uid: urllib.request.urlretrieve(B + paths[uid], f'{R}/work/glb/{k}.glb'); print(k)
