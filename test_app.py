import os, tempfile, unittest, threading, json, urllib.request
from pathlib import Path
from datetime import date,timedelta
import app

class JournalTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.old_db=app.DB
        app.DB=Path(self.temp.name)/"test.sqlite3"
        app.init()
        self.today=date.today().isoformat()
    def tearDown(self):
        app.DB=self.old_db
        self.temp.cleanup()
    def test_food_crud(self):
        data=dict(day=self.today,meal="Lunch",name="Rice",grams=100,calories=130,protein=2.7,carbs=28.2,fat=.3)
        self.assertEqual(app.save("foods",data)["foods"][0]["name"],"Rice")
        entry=app.state()["foods"][0]
        app.save("foods",{**data,"id":entry["id"],"grams":200,"calories":260})
        self.assertEqual(app.state()["foods"][0]["calories"],260)
        self.assertEqual(len(app.state()["foods"]),1)
    def test_weigh_in_review(self):
        app.save("weights",{"day":self.today,"kg":74})
        prior=(date.today()-timedelta(days=7)).isoformat()
        app.save("weights",{"day":prior,"kg":74.5})
        r=app.state()["review"]
        self.assertTrue(r["ready"])
        self.assertEqual(r["change"],-.5)
        self.assertEqual(app.state()["settings"]["calories"],0)
    def test_goal_change(self):
        with self.assertRaises(ValueError):
            app.goals(dict(calories=2000,protein=30,carbs=40,fat=30))
        app.goals(dict(calories=2000,protein=30,carbs=40,fat=30,confirmed=True))
        self.assertEqual(app.state()["settings"]["calories"],2000)
        self.assertEqual(len(app.state()["reviews"]),1)
        with self.assertRaises(ValueError):
            app.goals(dict(calories=2000,protein=30,carbs=10,fat=30,confirmed=True))
    def test_demo(self):
        self.assertTrue(app.demo()["foods"])
        with self.assertRaises(ValueError):app.demo()
    def test_http_workflow(self):
        server=app.ThreadingHTTPServer(("127.0.0.1",0),app.Handler)
        thread=threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        base=f"http://127.0.0.1:{server.server_port}"
        def request(path,p=None):
            req=urllib.request.Request(base+path,data=json.dumps(p).encode() if p is not None else None,headers={"Content-Type":"application/json"} if p is not None else {})
            with urllib.request.urlopen(req,timeout=4) as response:
                if response.headers.get("Content-Type","").startswith("application/json"): return json.load(response)
                return response.read()
        try:
            for file in ("/","/style.css","/pwa.css","/app.js","/manifest.webmanifest","/sw.js","/icons/icon.svg","/icons/icon-512.png","/vendor/zxing-browser.min.js"):
                self.assertTrue(request(file))
            self.assertEqual(request("/api/state")["foods"],[])
            data=request("/api/demo",{})
            self.assertTrue(data["review"]["ready"])
            data=request("/api/plan-log",{"id":data["plans"][0]["id"]})
            self.assertFalse(data["plans"])
            p=dict(day=self.today,meal="Snack",name="Test food",grams=100,calories=200,protein=20,carbs=25,fat=2)
            data=request("/api/foods",p)
            self.assertTrue(any(r["name"]=="Test food" for r in data["foods"]))
            data=request("/api/workouts",{"day":self.today,"name":"Bike","minutes":30})
            self.assertTrue(any(r["name"]=="Bike" for r in data["workouts"]))
            data=request("/api/goals",{"calories":2000,"protein":30,"carbs":40,"fat":30,"confirmed":True})
            self.assertEqual(data["settings"]["calories"],2000)
            data=request("/api/clear-demo",{})
            row=next(r for r in data["foods"] if r["name"]=="Test food")
            data=request("/api/delete",{"table":"foods","id":row["id"]})
            self.assertFalse(any(r["name"]=="Test food" for r in data["foods"]))
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)
    def test_invalid(self):
        with self.assertRaises(ValueError):app.number(float("nan"),"grams")
        with self.assertRaises(ValueError):app.lookup_barcode("invalid")
if __name__=="__main__":unittest.main()
