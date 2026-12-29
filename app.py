"""Nourish — local-first nutrition and workout dashboard (Python 3.10+)."""
from __future__ import annotations
import argparse
import base64
import json
import math
import os
import re
import sqlite3
import statistics
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from datetime import date, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB = Path(os.getenv("NOURISH_DB", ROOT / "nourish.sqlite3"))
MEALS = ("Breakfast", "Lunch", "Dinner", "Snack")
NUTRIENTS = ("calories", "protein", "carbs", "fat")

# Illustrative typical values per 100 g. Labels and actual portions take priority.
FOODS = [
    ("Oats, dry", 379, 13.2, 67.7, 6.5), ("Greek yogurt, plain", 73, 9.9, 3.9, 1.9),
    ("Banana", 89, 1.1, 22.8, .3), ("Apple", 52, .3, 13.8, .2),
    ("Chicken breast, cooked", 165, 31, 0, 3.6), ("Rice, cooked", 130, 2.7, 28.2, .3),
    ("Egg, whole", 143, 12.6, .7, 9.5), ("Salmon, cooked", 206, 22, 0, 12),
    ("Avocado", 160, 2, 8.5, 14.7), ("Broccoli, cooked", 35, 2.4, 7.2, .4),
    ("Whole wheat bread", 247, 13, 41, 3.4), ("Peanut butter", 588, 25, 20, 50),
    ("Milk, 2%", 50, 3.3, 4.8, 2), ("Pasta, cooked", 158, 5.8, 30.9, .9),
    ("Tofu, firm", 144, 17.3, 2.8, 8.7), ("Black beans, cooked", 132, 8.9, 23.7, .5),
    ("Olive oil", 884, 0, 0, 100), ("Potato, cooked", 87, 1.9, 20.1, .1),
    ("Blueberries", 57, .7, 14.5, .3), ("Cottage cheese", 98, 11.1, 3.4, 4.3),
    ("Ground beef, cooked", 250, 26, 0, 15), ("Almonds", 579, 21.2, 21.6, 49.9),
    ("Tuna, canned in water", 116, 25.5, 0, .8), ("Quinoa, cooked", 120, 4.4, 21.3, 1.9),
]
def db():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    return con

def init():
    with db() as con:
        con.executescript("""
        CREATE TABLE IF NOT EXISTS foods(id INTEGER PRIMARY KEY, day TEXT, meal TEXT, name TEXT, grams REAL, calories REAL, protein REAL, carbs REAL, fat REAL, source TEXT);
        CREATE TABLE IF NOT EXISTS plans(id INTEGER PRIMARY KEY, day TEXT, meal TEXT, name TEXT, grams REAL, calories REAL, protein REAL, carbs REAL, fat REAL, source TEXT);
        CREATE TABLE IF NOT EXISTS workouts(id INTEGER PRIMARY KEY, day TEXT, name TEXT, minutes REAL, sets INTEGER, reps INTEGER, load REAL, note TEXT);
        CREATE TABLE IF NOT EXISTS weights(id INTEGER PRIMARY KEY, day TEXT UNIQUE, kg REAL, note TEXT);
        CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY CHECK(id=1), calories REAL, protein REAL, carbs REAL, fat REAL);
        INSERT OR IGNORE INTO settings VALUES(1,0,30,40,30);
        CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY, day TEXT, old_calories REAL, new_calories REAL, note TEXT);
        """)
        
def days(value):
    if not isinstance(value, str): raise ValueError("Choose a valid date.")
    return date.fromisoformat(value).isoformat()

def number(value, label, low=0, high=100000):
    try: x = float(value)
    except (ValueError, TypeError): raise ValueError(f"Enter a valid {label}.")
    if not math.isfinite(x) or not low <= x <= high: raise ValueError(f"Check {label}: expected {low}–{high}.")
    return round(x, 2)

def string(value, label, limit=160):
    x = str(value or "").strip()
    if not x or len(x)>limit: raise ValueError(f"Enter {label} (up to {limit} characters).")
    return x

def row_data(table, p):
    day = days(p.get("day"))
    if table in ("foods", "plans"):
        meal = p.get("meal")
        if meal not in MEALS: raise ValueError("Choose a meal.")
        return dict(day=day, meal=meal, name=string(p.get("name"),"a food name"),
                    grams=number(p.get("grams"),"portion in grams",.1,10000),
                    **{k:number(p.get(k), k) for k in NUTRIENTS},
                    source=string(p.get("source") or "Manual entry","source"))
    if table == "workouts":
        return dict(day=day,name=string(p.get("name"),"a workout name"),
                    minutes=number(p.get("minutes"),"duration",1,1440),
                    sets=int(number(p.get("sets",0),"sets",0,1000)),
                    reps=int(number(p.get("reps",0),"reps",0,1000)),
                    load=number(p.get("load",0),"load in kg",0,2000),note=str(p.get("note",""))[:500])
    if table == "weights":
        return dict(day=day,kg=number(p.get("kg"),"weight in kg",1,1000),note=str(p.get("note",""))[:500])
    raise ValueError("Unknown record type.")

def review(weights):
    """Neutral trend review. Never converts weight change into dietary restriction."""
    if len(weights)<2:
        return {"message":"Log at least two weigh-ins separated by a week to review a trend.", "ready":False}
    weights=sorted(weights,key=lambda x:x["day"])
    last=date.fromisoformat(weights[-1]["day"])
    recent=[r["kg"] for r in weights if 0 <= (last-date.fromisoformat(r["day"])).days < 7]
    previous=[r["kg"] for r in weights if 7 <= (last-date.fromisoformat(r["day"])).days < 14]
    if not previous:
        return {"message":"A prior week of measurements is needed to compare weekly averages.", "ready":False}
    a,b=statistics.mean(previous),statistics.mean(recent)
    change=round(b-a,2)
    return {"ready":True,"current":round(b,2),"previous":round(a,2),"change":change,
            "message":"Weekly averages are available to review. Weight varies with hydration and other factors. Keep your current target unless an approved plan calls for a change."}

def state():
    with db() as con:
        result={t:[dict(r) for r in con.execute(f"SELECT * FROM {t} ORDER BY day DESC,id DESC")] for t in ("foods","plans","workouts","weights","reviews")}
        result["settings"]=dict(con.execute("SELECT * FROM settings WHERE id=1").fetchone())
    result["review"]=review(result["weights"])
    result["ai_configured"]=bool(os.getenv("OPENAI_API_KEY"))
    return result

def save(table,p):
    data=row_data(table,p)
    with db() as con:
        if p.get("id"):
            con.execute(f"UPDATE {table} SET "+",".join(f"{k}=?" for k in data)+" WHERE id=?",[*data.values(),int(p["id"])])
        elif table=="weights":
            con.execute("INSERT INTO weights(day,kg,note) VALUES(?,?,?) ON CONFLICT(day) DO UPDATE SET kg=excluded.kg,note=excluded.note",list(data.values()))
        else:
            con.execute(f"INSERT INTO {table} ({','.join(data)}) VALUES ({','.join('?' for _ in data)})",list(data.values()))
    return state()

def goals(p):
    target=number(p.get("calories"),"daily calorie target",0,20000)
    ratios=[number(p.get(k),k+" percent",0,100) for k in ("protein","carbs","fat")]
    if abs(sum(ratios)-100)>.01: raise ValueError("Macro percentages need to add up to 100%.")
    if target and not p.get("confirmed"): raise ValueError("Confirm this is your own or professionally agreed target.")
    with db() as con:
        old=con.execute("SELECT calories FROM settings WHERE id=1").fetchone()[0]
        con.execute("UPDATE settings SET calories=?,protein=?,carbs=?,fat=? WHERE id=1",[target,*ratios])
        if old!=target: con.execute("INSERT INTO reviews(day,old_calories,new_calories,note) VALUES(?,?,?,?)",(date.today().isoformat(),old,target,str(p.get("note") or "User-confirmed target")[:400]))
    return state()

def demo():
    with db() as con:
        if any(con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in ("foods","plans","workouts","weights")):
            raise ValueError("Sample data is only available in an empty log.")
        today=date.today()
        for i in range(7):
            d=(today-timedelta(days=i)).isoformat()
            for meal,name,grams,cal,p,c,f in [("Breakfast","Greek yogurt & berries",220,230,22,25,5),("Lunch","Chicken rice bowl",350,570,43,62,17),("Dinner","Salmon with quinoa",320,610,38,53,27),("Snack","Apple & almonds",150,220,6,29,11)]:
                if i==0 and meal in ("Dinner","Snack"): continue
                con.execute("INSERT INTO foods(day,meal,name,grams,calories,protein,carbs,fat,source) VALUES(?,?,?,?,?,?,?,?,?)",(d,meal,name,grams,cal+(i%3)*15,p,c,f,"Demo data"))
        for i,kg in enumerate([73.5,73.4,73.8,73.7,73.6]):
            con.execute("INSERT INTO weights(day,kg,note) VALUES(?,?,?)",((today-timedelta(days=i*7)).isoformat(),kg,"Demo data"))
        for i in [0,2,4]:
            con.execute("INSERT INTO workouts(day,name,minutes,sets,reps,load,note) VALUES(?,?,?,?,?,?,?)",((today-timedelta(days=i)).isoformat(),"Full body strength",45,3,10,30,"Demo data"))
        con.execute("INSERT INTO plans(day,meal,name,grams,calories,protein,carbs,fat,source) VALUES(?,?,?,?,?,?,?,?,?)",(today.isoformat(),"Dinner","Salmon with quinoa",320,610,38,53,27,"Demo data"))
    return state()

def lookup_barcode(code):
    if not re.fullmatch(r"\d{8,14}",code): raise ValueError("Enter the 8–14 digits below the barcode.")
    url=f"https://world.openfoodfacts.org/api/v2/product/{code}.json?fields=product_name,brands,nutriments"
    req=urllib.request.Request(url,headers={"User-Agent":"NourishLocal/1.0 (personal nutrition journal)"})
    try:
        with urllib.request.urlopen(req,timeout=10) as resp: payload=json.load(resp)
    except urllib.error.HTTPError as e:
        if e.code==404: raise ValueError("Product not found. Try manual entry.")
        raise ValueError("Food database unavailable; try again or enter the label manually.")
    except (OSError,ValueError): raise ValueError("Food database unavailable; try again or enter the label manually.")
    if payload.get("status")!=1: raise ValueError("Product not found. Try manual entry.")
    product=payload.get("product",{}); n=product.get("nutriments",{})
    keys=["energy-kcal_100g","proteins_100g","carbohydrates_100g","fat_100g"]
    if not all(k in n and n[k] is not None for k in keys): raise ValueError("This product has incomplete nutrition values; use the package label.")
    return {"name":product.get("product_name") or "Packaged food","grams":100,
            **{k:number(n[src],k) for k,src in zip(NUTRIENTS,keys)},"source":"Open Food Facts"}

def estimate(p):
    key=os.getenv("OPENAI_API_KEY")
    if not key: raise ValueError("Set OPENAI_API_KEY before starting the app to enable AI estimation.")
    description=str(p.get("description") or "").strip()[:1500]
    photo=p.get("image")
    if not description and not photo: raise ValueError("Describe a meal or attach a photo.")
    content=[{"type":"input_text","text":"Estimate ONLY the nutrition of this food, not a calorie goal or weight-loss plan. Provide a conservative approximate portion estimate and uncertainty. Output a JSON object with name, grams, calories, protein, carbs, fat (numbers in grams except calories), notes (string). If impossible to identify, return {\"error\":\"Please describe food and portion.\"}. Meal description: "+description}]
    if photo:
        if not isinstance(photo,str) or len(photo)>7_000_000 or not re.match(r"^data:image/(jpeg|png|webp);base64,",photo): raise ValueError("Use a JPEG, PNG or WebP image up to 5 MB.")
        try: base64.b64decode(photo.split(",",1)[1],validate=True)
        except Exception: raise ValueError("Invalid image.")
        content.append({"type":"input_image","image_url":photo,"detail":"auto"})
    request={"model":os.getenv("OPENAI_MODEL","gpt-4.1-mini"),"input":[{"role":"user","content":content}],"store":False,"max_output_tokens":600,"text":{"format":{"type":"json_object"}}}
    req=urllib.request.Request("https://api.openai.com/v1/responses",data=json.dumps(request).encode(),headers={"Authorization":"Bearer "+key,"Content-Type":"application/json"})
    try:
        with urllib.request.urlopen(req,timeout=60) as response: result=json.load(response)
        raw="".join(c.get("text","") for item in result.get("output",[]) for c in item.get("content",[]) if c.get("type")=="output_text")
        obj=json.loads(raw)
    except (OSError,ValueError,KeyError): raise ValueError("AI estimation failed. Check your API key, model access and connection, or enter manually.")
    if obj.get("error"): raise ValueError(str(obj["error"])[:200])
    return {"name":string(obj.get("name"),"food name"),"grams":number(obj.get("grams"),"grams",.1,10000),
            **{k:number(obj.get(k),k) for k in NUTRIENTS},"source":"AI estimate","notes":str(obj.get("notes","Approximate only. Check portion and label."))[:500]}

class Handler(BaseHTTPRequestHandler):
    def send_json(self, obj, status=200):
        body=json.dumps(obj,allow_nan=False).encode()
        self.send_response(status);self.send_header("Content-Type","application/json; charset=utf-8");self.send_header("Content-Length",str(len(body)));self.send_header("Cache-Control","no-store");self.end_headers();self.wfile.write(body)
    def do_GET(self):
        path=urllib.parse.urlparse(self.path).path
        try:
            if path=="/api/state": return self.send_json(state())
            if path=="/api/catalog": return self.send_json([{"name":f[0],"grams":100,**dict(zip(NUTRIENTS,f[1:])),"source":"Approximate reference"} for f in FOODS])
            if path=="/api/estimate": return self.send_json({"configured":False})
            assets={
                "/":("index.html","text/html"),
                "/style.css":("style.css","text/css"),
                "/pwa.css":("pwa.css","text/css"),
                "/app.js":("app.js","text/javascript"),
                "/manifest.webmanifest":("manifest.webmanifest","application/manifest+json"),
                "/sw.js":("sw.js","text/javascript"),
                "/icons/icon.svg":("icons/icon.svg","image/svg+xml"),
                "/icons/icon-512.png":("icons/icon-512.png","image/png"),
                "/vendor/zxing-browser.min.js":("vendor/zxing-browser.min.js","text/javascript"),
            }
            if path not in assets: return self.send_error(404)
            filename,mime=assets[path];body=(ROOT/"static"/filename).read_bytes()
            self.send_response(200);self.send_header("Content-Type",mime+"; charset=utf-8");self.send_header("Content-Length",str(len(body)));self.send_header("X-Content-Type-Options","nosniff");self.end_headers();self.wfile.write(body)
        except (ValueError,sqlite3.Error) as e: self.send_json({"error":str(e)},400)
    def do_POST(self):
        try:
            # Same-origin JSON requests only; local application, never expose publicly.
            if self.headers.get("Content-Type","").split(";")[0]!="application/json": raise ValueError("JSON required.")
            origin=self.headers.get("Origin")
            if origin and urllib.parse.urlparse(origin).netloc!=self.headers.get("Host"): raise ValueError("Cross-origin requests are not allowed.")
            size=int(self.headers.get("Content-Length","0"))
            if size<=0 or size>8_000_000: raise ValueError("Request too large or empty.")
            p=json.loads(self.rfile.read(size))
            if not isinstance(p,dict): raise ValueError("Invalid request.")
            path=urllib.parse.urlparse(self.path).path
            if path=="/api/barcode": return self.send_json(lookup_barcode(str(p.get("code",""))))
            if path=="/api/estimate": return self.send_json(estimate(p))
            if path=="/api/goals": return self.send_json(goals(p))
            if path=="/api/demo": return self.send_json(demo())
            if path=="/api/clear-demo":
                with db() as con:
                    for table in ("foods","plans"):con.execute(f"DELETE FROM {table} WHERE source='Demo data'")
                    for table in ("workouts","weights"):con.execute(f"DELETE FROM {table} WHERE note='Demo data'")
                return self.send_json(state())
            if path=="/api/delete":
                t=p.get("table")
                if t not in ("foods","plans","workouts","weights"): raise ValueError("Unknown record type.")
                with db() as con: con.execute(f"DELETE FROM {t} WHERE id=?",(int(p["id"]),))
                return self.send_json(state())
            if path=="/api/plan-log":
                with db() as con:
                    r=con.execute("SELECT day,meal,name,grams,calories,protein,carbs,fat,source FROM plans WHERE id=?",(int(p["id"]),)).fetchone()
                    if r is None: raise ValueError("Plan not found.")
                    con.execute("INSERT INTO foods(day,meal,name,grams,calories,protein,carbs,fat,source) VALUES(?,?,?,?,?,?,?,?,?)",tuple(r))
                    con.execute("DELETE FROM plans WHERE id=?",(int(p["id"]),))
                return self.send_json(state())
            table=path.removeprefix("/api/")
            if table in ("foods","plans","workouts","weights"): return self.send_json(save(table,p))
            self.send_json({"error":"Not found"},404)
        except (ValueError,TypeError,KeyError,sqlite3.Error) as e: self.send_json({"error":str(e)},400)
        except Exception: self.send_json({"error":"Unexpected server error. Check the terminal."},500)

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--port",type=int,default=8765);parser.add_argument("--no-browser",action="store_true");args=parser.parse_args()
    init()
    server=ThreadingHTTPServer(("127.0.0.1",args.port),Handler)
    url=f"http://127.0.0.1:{args.port}"
    print(f"Nourish running at {url} (Ctrl+C to stop).")
    if not args.no_browser: webbrowser.open(url)
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally: server.server_close()
if __name__=="__main__": main()
