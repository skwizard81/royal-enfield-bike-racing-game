"""Downloads the CC0 sky, textures and models from Poly Haven into public/assets."""
import json, os, urllib.request

UA = {"User-Agent": "bike-game-asset-fetch"}
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "public", "assets")

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA)).read()

def save(url, rel):
    path = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as out:
        out.write(get(url))
    print(rel, os.path.getsize(path) // 1024, "KB")

def files(asset):
    return json.loads(get(f"https://api.polyhaven.com/files/{asset}"))

save(files("belfast_sunset_puresky")["hdri"]["2k"]["hdr"]["url"], "sky.hdr")

for asset, name in [("asphalt_04", "road"), ("coast_sand_01", "sand"), ("concrete_pavement", "pave")]:
    data = files(asset)
    for key, short in [("Diffuse", "diff"), ("nor_gl", "nor"), ("Rough", "rough")]:
        save(data[key]["2k" if name == "road" else "1k"]["jpg"]["url"], f"tex/{name}_{short}.jpg")

for asset in ["street_lamp_01", "coast_rocks_01"]:
    gltf = files(asset)["gltf"]["1k"]["gltf"]
    save(gltf["url"], f"models/{asset}/{asset}.gltf")
    for rel, info in gltf["include"].items():
        save(info["url"], f"models/{asset}/{rel}")
