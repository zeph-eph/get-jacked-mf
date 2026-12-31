"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=(v,d=0)=>Number(v||0).toLocaleString("en-CA",{maximumFractionDigits:d,minimumFractionDigits:d});
const localDay=d=>{const t=new Date(d);return new Date(t.getTime()-t.getTimezoneOffset()*60000).toISOString().slice(0,10)};
const localTime=()=>{const d=new Date();return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")};
const formatTime=value=>{const match=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value||""));return match?new Date(2000,0,1,Number(match[1]),Number(match[2])).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):"Time not recorded"};
const shift=(d,n)=>{const t=new Date(d+"T12:00:00");t.setDate(t.getDate()+n);return localDay(t)};
const nice=d=>new Date(d+"T12:00:00").toLocaleDateString("en-CA",{month:"short",day:"numeric"});
const names={overview:"Today",meals:"Food log",workouts:"Workouts",progress:"Progress",settings:"My targets"};
const diets={high_protein:{label:"High Protein Diet",protein:40,carbs:30,fat:30},balanced:{label:"Balanced Diet",protein:30,carbs:40,fat:30},high_carb:{label:"High Carb Diet",protein:25,carbs:55,fat:20}};
const nuts=["calories","protein","carbs","fat"], macros=[["protein","Protein","#FF1493"],["carbs","Carbohydrates","#ff69b4"],["fat","Fat","#b00d63"]];
let state=null,catalog=[],day=localDay(new Date()),page="overview",range=28,stream=null,scanTimer=null,toastTimer=null;
const DB_KEY="nourish.pwa.v1";
const THEME_KEY="nourish.theme.v1";
const DEFAULT_AI_ENDPOINT="https://get-jacked-mf.netlify.app/api/estimate";
function setTheme(theme){const selected=theme==="light"?"light":"dark";document.documentElement.dataset.theme=selected;const meta=$('meta[name="theme-color"]');if(meta)meta.content=selected==="light"?"#ffffff":"#FF1493";localStorage.setItem(THEME_KEY,selected)}
setTheme(localStorage.getItem(THEME_KEY)==="light"?"light":"dark");
function getAiToken(){return localStorage.getItem("nourish.ai-token")||sessionStorage.getItem("nourish.ai-token")||""}
function saveAiToken(value){localStorage.setItem("nourish.ai-token",value);sessionStorage.removeItem("nourish.ai-token")}
function clearAiToken(){localStorage.removeItem("nourish.ai-token");sessionStorage.removeItem("nourish.ai-token")}
const FOODS=[
 ["Oats, dry",379,13.2,67.7,6.5],
 ["Oatmeal, cooked with water",71,2.5,12,1.5],
 ["Rice, white, dry",365,7.1,80,0.7],
 ["Rice, white, cooked",130,2.7,28.2,0.3],
 ["Rice, brown, dry",370,7.5,77.2,2.7],
 ["Rice, brown, cooked",123,2.7,25.6,1],
 ["Quinoa, dry",368,14.1,64.2,6.1],
 ["Quinoa, cooked",120,4.4,21.3,1.9],
 ["Pasta, regular, dry",371,13,75,1.5],
 ["Pasta, regular, cooked",158,5.8,30.9,0.9],
 ["Pasta, whole wheat, dry",352,13,70,2.5],
 ["Pasta, whole wheat, cooked",149,5.9,30.1,1.7],
 ["Couscous, cooked",112,3.8,23.2,0.2],
 ["Barley, cooked",123,2.3,28.2,0.4],
 ["Bread, whole wheat",247,13,41,3.4],
 ["Bread, white",266,8.9,49.4,3.2],
 ["Bread, sourdough",289,11,56,1.2],
 ["Bread, rye",259,8.5,48.3,3.3],
 ["Tortilla, flour",312,8.3,52,8.3],
 ["Tortilla, corn",218,5.7,44.6,2.9],
 ["Bagel, plain",270,10.7,53.4,1.6],
 ["Potato, raw",77,2,17.5,0.1],
 ["Potato, boiled",87,1.9,20.1,0.1],
 ["Potato, baked",93,2.5,21.2,0.1],
 ["French fries, cooked",312,3.4,41,15],
 ["Sweet potato, raw",86,1.6,20.1,0.1],
 ["Sweet potato, baked",90,2,20.7,0.2],
 ["Chicken breast, raw, skinless",120,22.5,0,2.6],
 ["Chicken breast, cooked, skinless",165,31,0,3.6],
 ["Chicken thigh, raw, skinless",121,19.7,0,4.7],
 ["Chicken thigh, cooked, skinless",209,26,0,10.9],
 ["Chicken drumstick, cooked, meat only",175,28.3,0,5.7],
 ["Turkey breast, raw, skinless",114,23.7,0,1.5],
 ["Turkey breast, roasted, skinless",135,29,0,1.6],
 ["Ground turkey, 93% lean (93/7), raw",150,21,0,7],
 ["Ground turkey, 93% lean (93/7), cooked",203,27,0,10],
 ["Ground beef, 80% lean (80/20), raw",254,17.2,0,20],
 ["Ground beef, 80% lean (80/20), cooked, drained",254,25.9,0,17.2],
 ["Ground beef, 85% lean (85/15), raw",215,18.6,0,15],
 ["Ground beef, 85% lean (85/15), cooked, drained",250,26,0,15.5],
 ["Ground beef, 90% lean (90/10), raw",176,20,0,10],
 ["Ground beef, 90% lean (90/10), cooked, drained",217,27,0,11.8],
 ["Ground beef, 93% lean (93/7), raw",152,21.4,0,7],
 ["Ground beef, 93% lean (93/7), cooked, drained",172,26,0,7.5],
 ["Ground beef, 96% lean (96/4), raw",137,21.4,0,4],
 ["Ground beef, 96% lean (96/4), cooked, drained",150,26,0,5.5],
 ["Beef sirloin, raw, lean",150,21.5,0,6.5],
 ["Beef sirloin, cooked, lean",206,29,0,8.5],
 ["Pork tenderloin, raw, lean",120,22,0,3],
 ["Pork tenderloin, cooked, lean",143,26,0,3.5],
 ["Pork chop, raw, lean",160,21,0,8],
 ["Pork chop, cooked, lean",231,29,0,10],
 ["Bacon, cooked",541,37,1.4,42],
 ["Salmon, raw",208,20.4,0,13.4],
 ["Salmon, cooked",206,22,0,12],
 ["Tuna, canned in water, drained",116,25.5,0,0.8],
 ["Tuna, canned in oil, drained",198,29,0,8],
 ["Cod, raw",82,17.8,0,0.7],
 ["Cod, cooked",105,23,0,0.9],
 ["Shrimp, cooked",99,24,0,0.3],
 ["Egg, whole, raw",143,12.6,0.7,9.5],
 ["Egg, hard-boiled",155,12.6,1.1,10.6],
 ["Egg, poached, no added fat",143,12.5,0.7,9.5],
 ["Egg, fried, with cooking oil",196,13.6,0.8,15],
 ["Egg, scrambled, no added fat",149,10,1.6,10],
 ["Egg, scrambled, with milk",154,10,2.5,10.5],
 ["Egg white, raw",52,10.9,0.7,0.2],
 ["Egg white, cooked",59,12.2,0.7,0.2],
 ["Greek yogurt, nonfat, plain",59,10.3,3.6,0.4],
 ["Greek yogurt, 2% milkfat, plain",73,9.9,3.9,1.9],
 ["Greek yogurt, whole milk, plain",97,9,3.9,5],
 ["Yogurt, plain, whole milk",61,3.5,4.7,3.3],
 ["Milk, skim",34,3.4,5,0.1],
 ["Milk, 2%",50,3.3,4.8,2],
 ["Milk, whole",61,3.2,4.8,3.3],
 ["Cottage cheese, low-fat",82,11.1,3.4,2.3],
 ["Cottage cheese, full-fat",98,11.1,3.4,4.3],
 ["Cheddar cheese",403,24.9,1.3,33.1],
 ["Mozzarella, part-skim",254,24.3,2.8,15.9],
 ["Tofu, firm",144,17.3,2.8,8.7],
 ["Tofu, extra-firm",144,17.3,2.8,8.7],
 ["Tempeh",192,20.3,7.6,10.8],
 ["Black beans, cooked",132,8.9,23.7,0.5],
 ["Kidney beans, cooked",127,8.7,22.8,0.5],
 ["Chickpeas, cooked",164,8.9,27.4,2.6],
 ["Lentils, cooked",116,9,20.1,0.4],
 ["Broccoli, cooked",35,2.4,7.2,0.4],
 ["Spinach, raw",23,2.9,3.6,0.4],
 ["Spinach, cooked",23,3,3.8,0.3],
 ["Carrot, raw",41,0.9,9.6,0.2],
 ["Carrot, cooked",35,0.8,8.2,0.2],
 ["Tomato, raw",18,0.9,3.9,0.2],
 ["Cucumber, raw",15,0.7,3.6,0.1],
 ["Romaine lettuce, raw",17,1.2,3.3,0.3],
 ["Bell pepper, raw",31,1,6,0.3],
 ["Zucchini, cooked",17,1.2,3.1,0.3],
 ["Mushrooms, cooked",28,3.6,5.3,0.5],
 ["Green beans, cooked",35,1.9,7.9,0.3],
 ["Onion, raw",40,1.1,9.3,0.1],
 ["Avocado",160,2,8.5,14.7],
 ["Banana",89,1.1,22.8,0.3],
 ["Apple, with skin",52,0.3,13.8,0.2],
 ["Orange",47,0.9,11.8,0.1],
 ["Strawberries",32,0.7,7.7,0.3],
 ["Blueberries",57,0.7,14.5,0.3],
 ["Grapes",69,0.7,18.1,0.2],
 ["Pineapple",50,0.5,13.1,0.1],
 ["Mango",60,0.8,15,0.4],
 ["Pear",57,0.4,15.2,0.1],
 ["Watermelon",30,0.6,7.6,0.2],
 ["Peanut butter",588,25,20,50],
 ["Almond butter",614,21,19,56],
 ["Almonds",579,21.2,21.6,49.9],
 ["Walnuts",654,15.2,13.7,65.2],
 ["Chia seeds",486,16.5,42.1,30.7],
 ["Flaxseed",534,18.3,28.9,42.2],
 ["Olive oil",884,0,0,100],
 ["Avocado oil",884,0,0,100],
 ["Butter, salted",717,0.9,0.1,81],
 ["Whey protein powder, unflavored",400,80,8,6]
].map(([name,calories,protein,carbs,fat])=>({name,grams:100,calories,protein,carbs,fat,source:"Approximate reference"}));
const activityFactors={sedentary:1.2,light:1.375,moderate:1.55,active:1.725,very_active:1.9};
const legacyStepDefaults={sedentary:3500,light:6000,moderate:8500,active:11000,very_active:14000};
const trainingTypes={lifting:{label:"Lifting",met:5},crossfit:{label:"CrossFit / HIIT",met:8},running:{label:"Running",met:8},cycling:{label:"Cycling",met:6.8},swimming:{label:"Swimming",met:7},walking:{label:"Walking / hiking",met:3.5},yoga:{label:"Yoga / mobility",met:2.5},other:{label:"Other training",met:4.5}};
const MAX_WEEKLY_LOSS=1,MAX_WEEKLY_GAIN=.5,LOSS_WARNING_THRESHOLD=.5;
function emptyLocal(){return {foods:[],plans:[],workouts:[],weights:[],reviews:[],settings:{calories:0,protein:30,carbs:40,fat:30},profile:null}}
function localState(){let raw=localStorage.getItem(DB_KEY);if(!raw)return emptyLocal();let saved=JSON.parse(raw),base=emptyLocal(),settings={...base.settings,...saved.settings},storedDiet=saved.profile?.diet,diet=storedDiet&&Object.hasOwn(diets,storedDiet)?storedDiet:Object.keys(diets).find(key=>["protein","carbs","fat"].every(name=>Number(settings[name])===diets[key][name]))||"balanced",preset=diets[diet];if(saved.profile)saved.profile={...saved.profile,diet};for(const list of [saved.foods,saved.plans])if(Array.isArray(list))for(const item of list)delete item.meal;Object.assign(settings,{protein:preset.protein,carbs:preset.carbs,fat:preset.fat});return {...base,...saved,settings}}
function saveLocal(value){try{localStorage.setItem(DB_KEY,JSON.stringify(value))}catch(e){if(e.name==="QuotaExceededError")throw Error("This device's browser storage is full. Export or remove old entries before saving.");throw e}}
function meanReview(weights){if(weights.length<2)return {message:"Log at least two weigh-ins separated by a week to review a trend.",ready:false};let sorted=[...weights].sort((a,b)=>a.day.localeCompare(b.day)),last=Date.parse(sorted.at(-1).day+"T12:00:00"),recent=sorted.filter(r=>last-Date.parse(r.day+"T12:00:00")>=0&&last-Date.parse(r.day+"T12:00:00")<7*86400000),previous=sorted.filter(r=>last-Date.parse(r.day+"T12:00:00")>=7*86400000&&last-Date.parse(r.day+"T12:00:00")<14*86400000);if(!previous.length)return {message:"A prior week of measurements is needed to compare weekly averages.",ready:false};let avg=a=>a.reduce((s,r)=>s+Number(r.kg),0)/a.length,a=avg(previous),b=avg(recent);return {ready:true,current:+b.toFixed(2),previous:+a.toFixed(2),change:+(b-a).toFixed(2),message:"Weekly averages are available to review. Weight varies with hydration and other factors. Keep your current target unless an approved plan calls for a change."}}
function bmr(profile){let constant=profile.equation==="male"?5:profile.equation==="female"?-161:-78;return 10*Number(profile.weight_kg)+6.25*Number(profile.height_cm)-5*Number(profile.age)+constant}
function activityEnergy(name,minutes,kg){let n=String(name||"").toLowerCase(),met=/run|jog/.test(n)?8:/cycl|bike/.test(n)?6.8:/swim/.test(n)?7:/strength|weight|gym/.test(n)?5:/yoga/.test(n)?2.5:/walk|hike/.test(n)?3.5:4;return met*3.5*kg/200*Number(minutes||0)}
function trainingEnergy(type,minutes,kg){let met=trainingTypes[type]?.met||4;return Math.max(0,(met-1)*3.5*Number(kg)/200*Number(minutes||0))}
function profileMovementEnergy(profile){let steps=Math.max(0,Number(profile.steps_per_day)||0),training=Array.isArray(profile.training)?profile.training:[],stepEnergy=steps*.0005*Number(profile.weight_kg),trainingEnergyPerDay=training.reduce((sum,item)=>sum+trainingEnergy(item.type,item.minutes,profile.weight_kg),0)/7;return stepEnergy+trainingEnergyPerDay}
function workoutEnergy(row,kg){
 let workout;
 if(Array.isArray(row.cardio)){
  let cardioMinutes=row.cardio.reduce((sum,item)=>sum+Number(item.minutes||0),0),otherMinutes=Math.max(0,Number(row.minutes||0)-cardioMinutes),hasStrength=Array.isArray(row.exercises)?row.exercises.length>0:Number(row.sets)>0;
  workout=activityEnergy(hasStrength?"strength training":"workout",otherMinutes,kg)+row.cardio.reduce((sum,item)=>sum+activityEnergy(item.type,item.minutes,kg),0);
 }else workout=activityEnergy(row.name,row.minutes,kg);
 return workout+(Array.isArray(row.activities)?row.activities.reduce((sum,item)=>sum+activityEnergy(item.name,item.minutes,kg),0):0)
}
function personalTarget(data){let profile=data.profile;if(profile?.calorie_override!=null)return Number(profile.calorie_override);if(!profile)return Number(data.settings.calories)||0;let maintenance;if(profile.steps_per_day!=null)maintenance=bmr(profile)+profileMovementEnergy(profile);else{let today=localDay(new Date()),recent=data.workouts.filter(w=>w.day>=shift(today,-6)&&w.day<=today),exercise=recent.reduce((s,w)=>s+workoutEnergy(w,profile.weight_kg),0)/7;maintenance=bmr(profile)*(activityFactors[profile.activity]||1.2)+exercise}return maintenance+Number(profile.weekly_rate||0)*7700/7+Number(profile.calorie_offset||0)}
function adjustmentFor(data){if(!data.profile||data.weights.length<2)return null;let rows=[...data.weights].sort((a,b)=>b.day.localeCompare(a.day)),recent=rows[0],prior=rows[1],days=(Date.parse(recent.day+"T12:00:00")-Date.parse(prior.day+"T12:00:00"))/86400000;if(days<6)return null;let actual=(Number(recent.kg)-Number(prior.kg))*7/days,desired=Number(data.profile.weekly_rate||0),delta=Math.max(-150,Math.min(150,Math.round(((desired-actual)*1100)/50)*50)),signature=prior.day+":"+prior.kg+"|"+recent.day+":"+recent.kg;return {actual,desired,delta,signature,applied:data.profile.last_adjustment===signature}}
function applyAdjustment(data,delta,signature){let profile=data.profile;profile.calorie_offset=Number(profile.calorie_offset||0)+delta;profile.last_adjustment=signature}
function validateProfile(p){let values=["age","height_cm","weight_kg","goal_weight_kg","goal_weeks"].map(k=>Number(p[k]));if(values.some(x=>!Number.isFinite(x))||values[0]<18||values[0]>100||values[1]<100||values[1]>250||values[2]<30||values[2]>350||values[3]<30||values[3]>350||!Number.isInteger(values[4])||values[4]<1||values[4]>520)throw Error("Check age, height, current weight, goal weight, and duration.");let steps=Number(p.steps_per_day),training=p.training,rate=(values[3]-values[2])/values[4];if(p.steps_per_day==null||p.steps_per_day===""||!Number.isFinite(steps)||steps<0||steps>60000||!Array.isArray(training)||training.length>12||training.some(item=>!item||!Object.hasOwn(trainingTypes,item.type)||!Number.isFinite(Number(item.minutes))||Number(item.minutes)<0||Number(item.minutes)>3000))throw Error("Enter valid daily steps and weekly training minutes.");if(rate < -MAX_WEEKLY_LOSS)throw Error("Automatic loss plans are limited to 1 kg/week; choose a longer duration or a closer goal.");if(rate>MAX_WEEKLY_GAIN)throw Error("Automatic weight-gain plans are limited to 0.5 kg/week; choose a longer duration or a closer goal.");if(rate < -LOSS_WARNING_THRESHOLD&&p.loss_confirmed!=="true")throw Error("Confirm the faster-loss warning before saving this plan.");if(!["female","male","midpoint"].includes(p.equation)||!Object.hasOwn(diets,p.diet))throw Error("Choose a valid BMR equation and diet.")}
async function api(path,p){if(path==="catalog")return FOODS;if(path==="state"){let s=localState();for(let key of ["foods","plans","workouts","weights","reviews"])s[key].sort((a,b)=>b.day.localeCompare(a.day)||(Number(b.id)||0)-(Number(a.id)||0));s.settings.calories=Math.round(personalTarget(s)||s.settings.calories);s.adjustment=adjustmentFor(s);s.review=meanReview(s.weights);let endpoint=(localStorage.getItem("nourish.ai-url")||DEFAULT_AI_ENDPOINT);try{let r=await fetch(endpoint,{method:"GET",cache:"no-store"});s.ai_configured=r.ok&&(await r.json()).configured===true}catch{s.ai_configured=false}return s}
if(path==="barcode"){if(!/^\d{8,14}$/.test(String(p.code||"")))throw Error("Enter the 8–14 digits below the barcode.");let r=await fetch("https://world.openfoodfacts.org/api/v2/product/"+encodeURIComponent(p.code)+"?fields=product_name,nutriments"),obj=await r.json();if(!r.ok||obj.status!==1)throw Error("Product not found or food database unavailable; enter the package label manually.");let n=obj.product?.nutriments||{},keys=["energy-kcal_100g","proteins_100g","carbohydrates_100g","fat_100g"];if(keys.some(k=>n[k]===undefined||n[k]===null))throw Error("Product nutrition is incomplete; use the package label.");return {name:obj.product.product_name||"Packaged food",grams:100,calories:+n[keys[0]],protein:+n[keys[1]],carbs:+n[keys[2]],fat:+n[keys[3]],source:"Open Food Facts"}}
if(path==="estimate"){let endpoint=(localStorage.getItem("nourish.ai-url")||DEFAULT_AI_ENDPOINT);let headers={"Content-Type":"application/json"},token=getAiToken();if(token)headers.Authorization="Bearer "+token;let r=await fetch(endpoint,{method:"POST",headers,body:JSON.stringify(p)}),obj=await r.json();if(!r.ok)throw Error(obj.error||"Estimate failed");return obj}
let s=localState(),tables=["foods","plans","workouts","weights"];
if(tables.includes(path)){let id=Number(p.id)||0;if(!id&&path==="weights"){let sameDay=s.weights.find(r=>r.day===p.day);if(sameDay)id=sameDay.id}let row={...p};delete row.id;for(let k of ["minutes","sets","reps","load","kg","grams","calories","protein","carbs","fat"])if(k in row&&row[k]!==""&&row[k]!=null)row[k]=Number(row[k]);if(id){let i=s[path].findIndex(x=>x.id===id);if(i<0)throw Error("Entry no longer exists.");s[path][i]={...s[path][i],...row,id}}else{s[path].push({...row,id:Math.max(0,...s[path].map(x=>Number(x.id)||0))+1})}if(path==="weights"&&s.profile){let newest=[...s.weights].sort((a,b)=>b.day.localeCompare(a.day))[0];if(newest)s.profile.weight_kg=Number(newest.kg)}}
else if(path==="goals"){let calorie=Number(p.calories),splits=["protein","carbs","fat"].map(k=>Number(p[k]));if(!Number.isFinite(calorie)||calorie<0||calorie>20000||splits.some(x=>!Number.isFinite(x)||x<0||x>100)||Math.abs(splits.reduce((a,b)=>a+b,0)-100)>.01)throw Error("Enter a valid calorie target and macro percentages totaling 100%.");if(calorie&&!p.confirmed)throw Error("Confirm this is your own or professionally agreed target.");let old=Number(s.settings.calories);Object.assign(s.settings,{calories:calorie,protein:splits[0],carbs:splits[1],fat:splits[2]});if(old!==calorie)s.reviews.unshift({id:Date.now(),day:localDay(new Date()),old_calories:old,new_calories:calorie,note:String(p.note||"User-confirmed target").slice(0,400)})}
else if(path==="profile"){validateProfile(p);let profileData={...p,steps_per_day:Number(p.steps_per_day),training:p.training.map(item=>({type:item.type,minutes:Number(item.minutes)}))};delete profileData.loss_confirmed;let diet=diets[p.diet],calorieOverride=s.profile?s.profile.calorie_override:(Number(s.settings.calories)>0?Number(s.settings.calories):null),goalWeight=Number(p.goal_weight_kg),goalWeeks=Number(p.goal_weeks);s.profile={...s.profile,...profileData,calorie_override:calorieOverride,age:Number(p.age),height_cm:Number(p.height_cm),weight_kg:Number(p.weight_kg),goal_weight_kg:goalWeight,goal_weeks:goalWeeks,weekly_rate:(goalWeight-Number(p.weight_kg))/goalWeeks,protein_pct:diet.protein,carbs_pct:diet.carbs,fat_pct:diet.fat,calorie_offset:Number(s.profile?.calorie_offset)||0};Object.assign(s.settings,{protein:diet.protein,carbs:diet.carbs,fat:diet.fat});s.settings.calories=Math.round(personalTarget(s))}
else if(path==="adjustment"){if(s.profile?.calorie_override!=null)throw Error("Clear the direct daily calorie target before applying a weigh-in adjustment.");let adjustment=adjustmentFor(s);if(!adjustment||adjustment.applied)throw Error("Add a new weekly weigh-in before applying another adjustment.");applyAdjustment(s,adjustment.delta,adjustment.signature)}
else if(path==="manual-target"){let calorie=Number(p.calories),old=Math.round(personalTarget(s));if(!Number.isFinite(calorie)||calorie<1||calorie>20000)throw Error("Enter a daily calorie target from 1 to 20,000 kcal.");if(!p.confirmed)throw Error("Confirm a qualified clinician recommended or reviewed this daily target.");if(s.profile)s.profile.calorie_override=calorie;s.settings.calories=calorie;if(old!==calorie)s.reviews.unshift({id:Date.now(),day:localDay(new Date()),old_calories:old,new_calories:calorie,note:"User-confirmed direct calorie target"})}
else if(path==="clear-manual-target"){let old=Math.round(personalTarget(s));if(s.profile)delete s.profile.calorie_override;else s.settings.calories=0;let next=Math.round(personalTarget(s));s.settings.calories=next;if(old!==next)s.reviews.unshift({id:Date.now(),day:localDay(new Date()),old_calories:old,new_calories:next,note:"Returned to calculated calorie target"})}
else if(path==="delete"){let list=s[p.table];if(!Array.isArray(list))throw Error("Unknown entry type.");s[p.table]=list.filter(r=>r.id!==Number(p.id))}
else if(path==="plan-log"){let row=s.plans.find(r=>r.id===Number(p.id));if(!row)throw Error("Plan not found.");let food={...row,time:localTime(),id:Math.max(0,...s.foods.map(x=>Number(x.id)||0))+1};delete food.meal;s.foods.push(food);s.plans=s.plans.filter(r=>r.id!==row.id)}
else if(path==="demo"){if([...s.foods,...s.plans,...s.workouts,...s.weights].length)throw Error("Sample data is only available in an empty log.");let today=localDay(new Date());for(let i=0;i<7;i++){let d=shift(today,-i);for(let [name,time,grams,cal,protein,carbs,fat] of [["Greek yogurt & berries","07:30",220,230,22,25,5],["Chicken rice bowl","12:15",350,570,43,62,17],["Salmon with quinoa","18:45",320,610,38,53,27],["Apple & almonds","21:00",150,220,6,29,11]])if(i!==0||!["18:45","21:00"].includes(time))s.foods.push({id:Date.now()+i*4+s.foods.length,day:d,time,name,grams,calories:cal+(i%3)*15,protein,carbs,fat,source:"Demo data"})}for(let i=0,weights=[73.5,73.4,73.8,73.7,73.6];i<weights.length;i++)s.weights.push({id:Date.now()+i,day:shift(today,-i*7),kg:weights[i],note:"Demo data"});for(let i of [0,2,4])s.workouts.push({id:Date.now()+100+i,day:shift(today,-i),name:"Strength training",minutes:45,sets:3,reps:10,load:30,note:"Demo data"});s.plans.push({id:Date.now()+500,day:today,name:"Salmon with quinoa",grams:320,calories:610,protein:38,carbs:53,fat:27,source:"Demo data"})}
else if(path==="clear-demo"){for(let t of ["foods","plans"])s[t]=s[t].filter(r=>r.source!=="Demo data");for(let t of ["workouts","weights"])s[t]=s[t].filter(r=>r.note!=="Demo data")}
else throw Error("Unknown request.");
saveLocal(s);let out={...s,settings:{...s.settings,calories:Math.round(personalTarget(s)||s.settings.calories)},review:meanReview(s.weights),adjustment:adjustmentFor(s)};return out}
function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.add("toast");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove("toast"),3600)}
function fail(e){toast(e.message||String(e))}
async function mutate(path,p,msg){state=await api(path,p);render();if(msg)toast(msg);return state}
function navigate(p){page=p;location.hash=p;render()}
function pageFromHash(value){return value==="diary"||value==="plan"?"meals":Object.hasOwn(names,value)?value:"overview"}
function total(list){return nuts.reduce((o,k)=>{o[k]=list.reduce((v,r)=>v+Number(r[k]||0),0);return o},{})}
function selected(table,d=day){return state[table].filter(r=>r.day===d)}
function targets(){let t=state.settings;return {calories:t.calories,protein:t.calories*t.protein/400,carbs:t.calories*t.carbs/400,fat:t.calories*t.fat/900}}
function card(title,body,action=""){return '<section class="card"><div class="section-head"><h2>'+title+'</h2>'+action+'</div>'+body+'</section>'}
function empty(msg){return '<div class="empty">'+msg+'</div>'}
function btn(label,action,cls="small-btn"){return '<button class="'+cls+'" data-action="'+action+'">'+label+'</button>'}
function metric(label,value,unit,sub){return '<section class="card"><div class="stat-key">'+label+'</div><div class="stat-value">'+value+' <small>'+unit+'</small></div><div class="muted">'+sub+'</div></section>'}
function foodRow(r,table){const time=table==="foods"?'<time'+(r.time?' datetime="'+esc(r.time)+'"':"")+'>'+esc(formatTime(r.time))+'</time> · ':"";return '<div class="food-row"><div class="food-main"><b>'+esc(r.name)+'</b><small>'+time+fmt(r.grams,0)+' g · P '+fmt(r.protein,1)+' g · C '+fmt(r.carbs,1)+' g · F '+fmt(r.fat,1)+' g'+(r.source?" · "+esc(r.source):"")+'</small></div><div class="food-right"><strong>'+fmt(r.calories)+'</strong><small>kcal</small></div><div class="actions">'+(table==="plans"?btn("Log","plan-log:"+r.id):"")+'<button class="icon-button" title="Edit food" data-action="edit:'+table+':'+r.id+'">✎</button><button class="icon-button" title="Delete food" data-action="delete:'+table+':'+r.id+'">×</button></div></div>'}
function dailySummary(t,g){const preset=diets[state.profile?.diet]||null,remaining=Math.round(g.calories-t.calories),progress=g.calories?Math.max(0,Math.min(t.calories/g.calories*100,100)):0,rows=macros.map(([key,label,color])=>'<div class="macro-column"><b>'+label+'</b><strong>'+fmt(t[key],1)+' g</strong><small>of '+(g.calories?fmt(g[key],1)+" g":"—")+'</small><div class="track"><i style="background:'+color+';width:'+(g[key]?Math.min(t[key]/g[key]*100,100):0)+'%"></i></div></div>').join("");return card("Today",'<div class="calorie-content"><div class="ring" style="--pct:'+progress+'%"><div class="ring-inner"><strong>'+(g.calories?fmt(Math.abs(remaining)):"—")+'</strong><span>'+(g.calories?(remaining>=0?"kcal left":"kcal over"):"Set a target")+'</span></div></div><div class="metric-list"><div><b>'+fmt(t.calories)+' kcal</b><small>Consumed today</small></div><div><b>'+(g.calories?fmt(g.calories)+" kcal":"Not set")+'</b><small>Daily target</small></div></div></div><div class="macro-columns">'+rows+'</div><p class="macro-note">'+(preset?esc(preset.label)+" · grams use 4 kcal/g protein, 4 kcal/g carbs, and 9 kcal/g fat.":"Choose a diet under My targets to see daily macro requirements.")+'</p>')}
function foodTimeline(){const rows=selected("foods").slice().sort((a,b)=>String(a.time||"").localeCompare(String(b.time||""))),hours=Array.from({length:24},()=>[]),untimed=[];for(const row of rows){const match=/^([01]\d|2[0-3]):[0-5]\d$/.exec(String(row.time||""));if(match)hours[Number(match[1])].push(row);else untimed.push(row)}const slots=hours.map((items,hour)=>'<div class="timeline-hour"><time class="timeline-label">'+new Date(2000,0,1,hour).toLocaleTimeString([],{hour:"numeric"})+'</time><div class="timeline-slot">'+(items.length?items.map(row=>foodRow(row,"foods")).join(""):'<span class="timeline-empty"></span>')+'</div></div>').join("");return card("Food timeline",'<p class="hint">Daily log from 12:00 AM to 11:59 PM. Food entries appear at their logged time.</p>'+(rows.length?"":empty("No food logged for this day yet."))+(untimed.length?'<section class="timeline-untimed"><h3>Time not recorded</h3>'+untimed.map(row=>foodRow(row,"foods")).join("")+'</section>':"")+'<div class="food-timeline">'+slots+'</div><div class="timeline-end">11:59 PM · end of day</div>',btn("+ Log food","add:foods","primary"))}
function plannedMeals(){const rows=selected("plans");return rows.length?rows.map(f=>foodRow(f,"plans")).join(""):empty("Nothing planned yet")}
function chartMarkup(id,type,compact=false){return '<canvas id="'+id+'" data-chart="'+type+'" class="chart '+(compact?"compact":"")+'" role="img" aria-label="'+(type==="weight"?"Weight trend":type==="workout"?"Workout duration":type==="macro"?"Daily protein, carbohydrates and fats":"Daily logged calories")+' chart"></canvas>'}
function reviewCard(){const r=state.review;return card("Weekly target review",r.ready?'<div class="cards3" style="gap:8px;margin:10px 0 0"><div><span class="muted">Previous week</span><div class="stat-value" style="font-size:24px">'+fmt(r.previous,2)+' <small>kg</small></div></div><div><span class="muted">Recent week</span><div class="stat-value" style="font-size:24px">'+fmt(r.current,2)+' <small>kg</small></div></div><div><span class="muted">Change</span><div class="stat-value" style="font-size:24px">'+(r.change>0?"+":"")+fmt(r.change,2)+' <small>kg</small></div></div></div><p class="muted">'+esc(r.message)+'</p>'+(page==="settings"?"<p class=\"hint\">The optional calorie suggestion appears above.</p>":btn("Review & update my target","settings","primary")):'<p class="muted">'+esc(r.message)+'</p>'+btn("Log a weigh-in","add:weights","primary"))}
function personalSettingsMarkup(){
 const p=state.profile||{age:30,equation:"midpoint",height_cm:165,weight_kg:70,activity:"sedentary",weekly_rate:0,diet:"balanced"};
 const goalWeeks=Number(p.goal_weeks)||12,storedGoal=Number(p.goal_weight_kg),goalWeight=Number.isFinite(storedGoal)&&storedGoal>0?storedGoal:Math.min(350,Math.max(30,Number(p.weight_kg)+Number(p.weekly_rate||0)*goalWeeks));
 const options=(obj,selected)=>Object.entries(obj).map(([value,label])=>'<option value="'+value+'" '+(value===selected?"selected":"")+'>'+label+'</option>').join("");
 const equations={female:"Mifflin–St Jeor · female constant",male:"Mifflin–St Jeor · male constant",midpoint:"Mifflin–St Jeor · midpoint constant"};
 const steps=Number.isFinite(Number(p.steps_per_day))?Number(p.steps_per_day):(legacyStepDefaults[p.activity]||6000);
 const trainingOptions=Object.fromEntries(Object.entries(trainingTypes).map(([key,value])=>[key,value.label]));
 const trainingRows=Array.isArray(p.training)&&p.training.length?p.training:[{type:"lifting",minutes:0}];
 const trainingRow=row=>'<div class="training-row"><label>Training type<select data-training-type>'+options(trainingOptions,row.type||"lifting")+'</select></label><label>Minutes per week<input type="number" min="0" max="3000" step="15" value="'+esc(String(Number(row.minutes)||0))+'" data-training-minutes></label><button type="button" class="danger" data-remove-training>Remove</button></div>';
 const dietOptions=Object.fromEntries(Object.entries(diets).map(([key,value])=>[key,value.label]));
 let body='<p class="muted">Your target uses estimated resting energy, average daily steps, weekly training time, and your goal weight and duration. Steps and training make movement more measurable than an activity-level guess.</p><form id="profileForm"><div class="form-grid">'+input("age","Age (18–100)",p.age,"number",'min="18" max="100" step="1" required')+input("height_cm","Height (cm)",p.height_cm,"number",'min="100" max="250" step="0.1" required')+input("weight_kg","Current weight (kg)",p.weight_kg,"number",'min="30" max="350" step="0.1" required')+'<label>Mifflin–St Jeor equation<select name="equation">'+options(equations,p.equation)+'</select></label>'+input("steps_per_day","Average daily steps (outside workouts)",steps,"number",'min="0" max="60000" step="1" required')+'<section class="training-inputs full"><div class="section-head"><h3>Average weekly training</h3><button type="button" class="secondary" id="addTraining">+ Add type</button></div><p class="hint">Set minutes per week for each training type. Steps should exclude structured workout steps when possible; these activity estimates are approximate.</p><div class="training-rows" id="trainingRows">'+trainingRows.map(trainingRow).join("")+'</div></section>'+input("goal_weight_kg","Goal weight (kg)",goalWeight,"number",'min="30" max="350" step="0.1" required')+input("goal_weeks","Duration to goal (weeks)",goalWeeks,"number",'min="1" max="520" step="1" required')+'<label class="full">Diet<select name="diet">'+options(dietOptions,p.diet||"balanced")+'</select></label><div class="notice full" id="energyPreview"></div></div><div class="form-actions"><button class="primary">Save personal plan</button></div></form><p class="hint">Workout time entered above is used for the baseline target. Individual workouts are still logged and charted separately, but are not added a second time. Resting energy is an estimate, not a hard floor for this target. Loss goals up to 1 kg/week are allowed; faster than 0.5 kg/week requires confirmation. Gain goals remain limited to 0.5 kg/week.</p>';
 const adj=state.adjustment,review=state.review;
 body+='<hr class="divider"><h3>Weigh-in check-in</h3><p class="muted">'+esc(review.message)+'</p>';
 if(adj)body+='<p class="muted">Recent trend '+fmt(adj.actual,2)+' kg/week · planned '+fmt(adj.desired,2)+' kg/week.</p><p><b>Suggested adjustment: '+(adj.delta>0?"+":"")+adj.delta+' kcal/day</b></p>'+(adj.applied?'<p class="hint">This weigh-in pair has already been used.</p>':btn("Apply once to target","adjustment","primary"));
 body+=card("Gemini food and workout estimates",'<p class="muted">Food descriptions/photos and workout routine photos are sent only when you request an estimate. The Gemini key stays with the hosting provider.</p><form id="aiTokenForm"><label class="full">AI access code<input name="token" type="password" autocomplete="off" value="'+esc(getAiToken())+'" placeholder="Enter once; saved on this device"></label><p class="hint">Saved on this device after first entry.</p><div class="form-actions"><button class="secondary">Save access code</button><button type="button" class="danger" id="clearAiToken">Forget code</button></div></form>');
 return '<div class="row"><div>'+card("Personal energy plan",body)+'</div><div>'+reviewCard()+card("Your data",'<p class="muted">Food, workout, weight and profile records are stored in this browser on this device. They do not sync between devices.</p><p class="muted">Barcode lookup sends the barcode to Open Food Facts. Gemini receives food or workout photos only when you request an estimate.</p>'+btn("Load sample data","demo")+btn("Remove sample data","clear-demo","danger"))+'</div></div>'
}
function manualTargetMarkup(){let override=state.profile?.calorie_override??(!state.profile&&state.settings.calories?state.settings.calories:"");return card("Direct daily calorie target",'<p class="muted">Enter a daily calorie amount recommended by a qualified clinician. This overrides the calculated personal target; clearing it returns to the profile estimate.</p><form id="manualTargetForm"><div class="form-grid">'+input("calories","Daily calories (kcal)",override,"number",'min="1" max="20000" step="1" required')+'<label class="checkline full"><input type="checkbox" name="confirmed" required> I confirm a qualified clinician recommended or reviewed this target.</label></div><div class="form-actions"><button class="primary">Use this daily target</button><button type="button" class="secondary" id="clearManualTarget">Use calculated plan</button></div></form><p class="hint">While this override is active, automatic weigh-in adjustments do not change the daily target.</p>')}
function appearanceMarkup(){const light=document.documentElement.dataset.theme==="light";return card("Appearance",'<p class="muted">Choose a white background or keep the dark theme. This preference is saved on this device.</p><button type="button" class="theme-toggle" id="themeToggle" role="switch" aria-label="Light mode" aria-checked="'+light+'"><span>Light mode</span><span class="theme-toggle-state">'+(light?"On":"Off")+'</span><span class="theme-switch-track" aria-hidden="true"><span></span></span></button>')}
function render(){if(!state)return;$("#heading").textContent=names[page];$("#dateHeading").textContent=new Date(day+"T12:00:00").toLocaleDateString("en-CA",{weekday:"long",month:"long",day:"numeric",year:"numeric"});$("#day").value=day;$$("nav button").forEach(b=>b.classList.toggle("active",b.dataset.page===page));const t=total(selected("foods")),g=targets();let html="";
if(page==="overview"){
 const w=state.weights[0],weekly=state.workouts.filter(r=>r.day<=day&&r.day>=shift(day,-6)),mins=weekly.reduce((v,r)=>v+r.minutes,0);
 html=dailySummary(t,g)+'<div class="cards3">'+metric("Foods logged",selected("foods").length,"entries","Selected day")+metric("Activity this week",fmt(mins),"min",weekly.length+" sessions in seven days")+metric("Latest weigh-in",w?fmt(w.kg,1):"—",w?"kg":"",w?nice(w.day):"No weight recorded")+'</div>'+card("7-day nutrition",chartMarkup("overviewChart","energy",false)+'<div class="chart-legend"><i class="key-dot"></i>Logged calories · missing days have no bar</div>')+card(w?"Latest check-in":"Weekly check-in",w?'<p>'+esc(nice(w.day))+' · '+fmt(w.kg,1)+' kg</p>':'<p>Add your first weigh-in to start a trend.</p>',btn("Log weigh-in","add:weights"));
}
if(page==="meals"){const planned=total(selected("plans"));html=dailySummary(t,g)+foodTimeline()+card("Plan ahead",'<p class="muted">Planned foods stay separate from the daily log until you move them into the timeline.</p><div class="cards3">'+metric("Planned energy",fmt(planned.calories),"kcal","Selected day")+metric("Planned protein",fmt(planned.protein,1),"g","Selected day")+metric("Planned foods",selected("plans").length,"","Selected day")+'</div>'+plannedMeals(),btn("+ Plan food","add:plans","primary"))}
if(page==="workouts"){const w=selected("workouts"),week=state.workouts.filter(x=>x.day>=shift(day,-6)&&x.day<=day);html='<div class="cards3">'+metric("Sessions",w.length,"","Selected day")+metric("Workout duration",fmt(w.reduce((s,x)=>s+x.minutes,0)),"min","Selected day")+metric("Weekly sessions",week.length,"","Last seven days")+'</div>'+card("Workout and daily activity log",w.length?'<div class="table-wrap"><table><tr><th>Workout / activity</th><th>Full workout</th><th>Strength</th><th>Cardio</th><th>Daily activity</th><th>Actions</th></tr>'+w.map(r=>'<tr><td><b>'+esc(r.name)+'</b><div class="muted">'+esc(r.note||"")+'</div></td><td>'+fmt(r.minutes)+' min</td><td>'+workoutExercises(r).map(x=>esc(x.name)+" · "+fmt(x.sets)+" × "+fmt(x.reps)+" · "+fmt(x.weight_kg??x.load,1)+" kg").join("<br>")+'</td><td>'+((r.cardio||[]).map(x=>esc(x.type)+" · "+fmt(x.minutes)+" min").join("<br>")||"—")+'</td><td>'+((r.activities||[]).map(x=>esc(x.name)+" · "+fmt(x.minutes)+" min").join("<br>")||"—")+'</td><td>'+btn("Edit","edit:workouts:"+r.id)+' '+btn("Delete","delete:workouts:"+r.id,"danger")+'</td></tr>').join("")+'</table></div>':empty("You have not logged a workout or activity for this day."),btn("+ Log workout","add:workouts","primary"))+'<div style="height:18px"></div>'+card("Workout minutes · last 7 days",chartMarkup("activity","workout"))}
if(page==="progress"){let w=state.weights;html='<div class="cards3">'+metric("Latest weight",w.length?fmt(w[0].kg,1):"—",w.length?"kg":"","Latest recorded measurement")+metric("Weigh-ins",w.length,"","All recorded entries")+metric("Workouts",state.workouts.length,"","All recorded sessions")+'</div><div class="progress-actions">'+btn("+ Weigh-in","add:weights","primary")+'<select id="range" class="range-select" aria-label="Chart range">'+[7,28,90].map(n=>'<option '+(n===range?"selected":"")+' value="'+n+'">'+n+' days</option>').join("")+'</select></div><div class="row">'+card("Weight trend",chartMarkup("weight","weight")+'<p class="hint">Weight entries are shown in kg. Missing measurements are not assumed.</p>')+card("Energy intake",chartMarkup("energy","energy")+'<p class="hint">Only days with recorded food are plotted.</p>')+'</div><div class="row">'+reviewCard()+card("Activity trend",chartMarkup("workout","workout"))+'</div>'+card("Macro intake · grams",chartMarkup("macro","macro")+'<div class="chart-legend">'+macros.map(([k,l,c])=>'<i class="key-dot" style="background:'+c+'"></i>'+l).join(" ")+'</div>')+'<div style="height:18px"></div>'+card("Weigh-in history",w.length?'<div class="table-wrap"><table><tr><th>Date</th><th>Weight (kg)</th><th>Note</th><th>Actions</th></tr>'+w.map(r=>'<tr><td>'+esc(r.day)+'</td><td>'+fmt(r.kg,2)+'</td><td>'+esc(r.note)+'</td><td>'+btn("Edit","edit:weights:"+r.id)+' '+btn("Delete","delete:weights:"+r.id,"danger")+'</td></tr>').join("")+'</table></div>':empty("No weigh-ins yet."))}
if(page==="settings"){const s=state.settings;html='<div class="row">'+card("Calorie & macro targets",'<p class="muted">Enter a target from your own established plan. Get Jacked MF converts the macro percentages into grams and tracks them.</p><form id="goalsForm"><div class="form-grid"><label class="full">Daily energy target (kcal; 0 = no target)<input name="calories" type="number" min="0" required value="'+s.calories+'"></label><label>Protein (%)<input name="protein" type="number" min="0" max="100" step="0.1" required value="'+s.protein+'"></label><label>Carbohydrate (%)<input name="carbs" type="number" min="0" max="100" step="0.1" required value="'+s.carbs+'"></label><label>Fat (%)<input name="fat" type="number" min="0" max="100" step="0.1" required value="'+s.fat+'"></label><div class="notice" id="goalPreview"></div><label class="full">Reason for change (optional)<input name="note" maxlength="400" placeholder="e.g., updated plan"></label><label class="checkline full"><input type="checkbox" name="confirmed"> I confirm this is a target from my own established or professionally agreed plan, not an automatic weight-loss recommendation.</label></div><div class="form-actions"><button class="primary">Save targets</button></div></form>')+reviewCard()+'</div>'+card("Target change history",state.reviews.length?'<div class="table-wrap"><table><tr><th>Date</th><th>Previous kcal</th><th>New kcal</th><th>Reason</th></tr>'+state.reviews.map(r=>'<tr><td>'+esc(r.day)+'</td><td>'+fmt(r.old_calories)+'</td><td>'+fmt(r.new_calories)+'</td><td>'+esc(r.note)+'</td></tr>').join("")+'</table></div>':empty("No changes recorded."))+'<div style="height:18px"></div>'+card("Data & integrations",'<p class="muted">Records are stored in this browser. Barcode lookups use Open Food Facts. Food descriptions and photos are sent to the configured Gemini proxy only when you request an estimate.</p><p class="muted">AI integration: <b>'+(state.ai_configured?"Configured":"Not configured")+'</b></p><div class="progress-actions">'+btn("Load sample data","demo")+btn("Remove sample data","clear-demo","danger")+'</div>')}
 if(page==="settings")html=personalSettingsMarkup().replace("The Gemini key stays with the hosting provider.","The Gemini key stays on the separately hosted proxy server.")+manualTargetMarkup()+appearanceMarkup();
 $("#content").innerHTML=html;
 if($("#themeToggle"))$("#themeToggle").onclick=event=>{const toggle=event.currentTarget,light=toggle.getAttribute("aria-checked")!=="true";setTheme(light?"light":"dark");toggle.setAttribute("aria-checked",String(light));toggle.querySelector(".theme-toggle-state").textContent=light?"On":"Off"};
 if($("#range"))$("#range").onchange=e=>{range=+e.target.value;render()};
 if($("#goalsForm")){const form=$("#goalsForm");function preview(){let a=new FormData(form),c=+a.get("calories"),p=+a.get("protein"),b=+a.get("carbs"),f=+a.get("fat");$("#goalPreview").textContent="Split: "+fmt(p+b+f,1)+"% · "+fmt(c*p/400,1)+" g P / "+fmt(c*b/400,1)+" g C / "+fmt(c*f/900,1)+" g F"}preview();form.oninput=preview;form.onsubmit=async e=>{e.preventDefault();let data=Object.fromEntries(new FormData(form));data.confirmed=!!data.confirmed;try{await mutate("goals",data,"Targets saved")}catch(e){fail(e)}}}
 if($("#profileForm")){
  const form=$("#profileForm");
  const trainingRows=$("#trainingRows");
  function readTrainingRows(){return [...trainingRows.querySelectorAll(".training-row")].map(row=>({type:row.querySelector("[data-training-type]").value,minutes:Number(row.querySelector("[data-training-minutes]").value)})).filter(item=>item.minutes>0)}
  function preview(){
   const data=Object.fromEntries(new FormData(form)),profile={...data,age:+data.age,height_cm:+data.height_cm,weight_kg:+data.weight_kg,steps_per_day:+data.steps_per_day,training:readTrainingRows(),goal_weight_kg:+data.goal_weight_kg,goal_weeks:+data.goal_weeks},weeklyRate=(profile.goal_weight_kg-profile.weight_kg)/profile.goal_weeks;
   if(!profile.age||!profile.height_cm||!profile.weight_kg)return;
   if(!Number.isFinite(weeklyRate)){$("#energyPreview").classList.add("error");$("#energyPreview").textContent="Enter a valid goal weight and duration.";return}
   if(weeklyRate < -MAX_WEEKLY_LOSS||weeklyRate>MAX_WEEKLY_GAIN){$("#energyPreview").classList.add("error");$("#energyPreview").textContent=weeklyRate < -MAX_WEEKLY_LOSS?"This goal and duration require "+fmt(Math.abs(weeklyRate),2)+" kg/week. Automatic loss plans are limited to 1 kg/week; choose a longer duration or a closer goal.":"This goal and duration require "+fmt(weeklyRate,2)+" kg/week. Automatic weight-gain plans are limited to 0.5 kg/week; choose a longer duration or a closer goal.";return}
   $("#energyPreview").classList.remove("error");
   const rest=bmr(profile),movement=profileMovementEnergy(profile),calculated=rest+movement+weeklyRate*7700/7+(Number(state.profile?.calorie_offset)||0),target=state.profile?.calorie_override??calculated,diet=diets[profile.diet]||diets.balanced;
   $("#energyPreview").textContent="Estimated resting energy: "+fmt(rest)+" kcal/day · estimated movement: "+fmt(movement)+" kcal/day · personalized daily target: "+fmt(target)+" kcal/day · goal pace: "+fmt(weeklyRate,2)+" kg/week · "+diet.label+": "+fmt(target*diet.protein/400,1)+" g protein, "+fmt(target*diet.carbs/400,1)+" g carbs, and "+fmt(target*diet.fat/900,1)+" g fat. "+(state.profile?.calorie_override!=null?"Direct calorie target is active; automatic adjustments are paused.":"Movement is estimated from your step and weekly training entries.")+(weeklyRate < -LOSS_WARNING_THRESHOLD?" WARNING: Faster loss can produce a very low target, sometimes below estimated resting energy. Review the target carefully and consult a qualified clinician if unsure. Saving requires confirmation.":"");
  }
  $("#addTraining").onclick=()=>{if(trainingRows.children.length>=12){toast("Add up to 12 training types.");return}trainingRows.insertAdjacentHTML("beforeend",'<div class="training-row"><label>Training type<select data-training-type>'+Object.entries(trainingTypes).map(([value,item])=>'<option value="'+value+'">'+item.label+'</option>').join("")+'</select></label><label>Minutes per week<input type="number" min="0" max="3000" step="15" value="0" data-training-minutes></label><button type="button" class="danger" data-remove-training>Remove</button></div>');preview()};
  trainingRows.onclick=event=>{const remove=event.target.closest("[data-remove-training]");if(remove){remove.closest(".training-row").remove();preview()}};
  trainingRows.oninput=preview;trainingRows.onchange=preview;
  preview();form.oninput=preview;form.onchange=preview;
  form.onsubmit=async event=>{event.preventDefault();const data=Object.fromEntries(new FormData(form)),weeklyRate=(Number(data.goal_weight_kg)-Number(data.weight_kg))/Number(data.goal_weeks);data.steps_per_day=Number(data.steps_per_day);data.training=readTrainingRows();if(weeklyRate < -MAX_WEEKLY_LOSS){toast("Automatic loss plans are limited to 1 kg/week; choose a longer duration or a closer goal.");return}if(weeklyRate>MAX_WEEKLY_GAIN){toast("Automatic weight-gain plans are limited to 0.5 kg/week; choose a longer duration or a closer goal.");return}if(weeklyRate < -LOSS_WARNING_THRESHOLD){if(!confirm("Warning: this goal is "+fmt(Math.abs(weeklyRate),2)+" kg/week, faster than 0.5 kg/week. The calculated target may be very low, sometimes below estimated resting energy. Review it carefully and consult a qualified clinician if unsure. Do you want to save this plan?"))return;data.loss_confirmed="true"}try{await mutate("profile",data,"Personal plan saved")}catch(err){toast(err.message)}};
 }
 if($("#manualTargetForm")){const form=$("#manualTargetForm");form.onsubmit=async event=>{event.preventDefault();try{await mutate("manual-target",{calories:form.elements.calories.value,confirmed:form.elements.confirmed.checked},"Direct daily target saved")}catch(err){toast(err.message)}};$("#clearManualTarget").onclick=async()=>{try{await mutate("clear-manual-target",{},"Returned to calculated personal target")}catch(err){fail(err)}}}
 if($("#aiTokenForm")){const form=$("#aiTokenForm"),label=document.createElement("label"),endpoint=document.createElement("input");label.className="full";label.append("Gemini proxy endpoint");endpoint.type="url";endpoint.name="endpoint";endpoint.required=true;endpoint.placeholder="https://your-proxy.example/api/estimate";endpoint.value=(localStorage.getItem("nourish.ai-url")||DEFAULT_AI_ENDPOINT)||"";label.append(endpoint);form.prepend(label);form.onsubmit=e=>{e.preventDefault();try{const url=new URL(endpoint.value.trim());if(!url.pathname.endsWith("/api/estimate")||(url.protocol!=="https:"&&url.hostname!=="localhost"&&url.hostname!=="127.0.0.1"))throw Error("Use an HTTPS proxy URL ending in /api/estimate.");localStorage.setItem("nourish.ai-url",url.href);saveAiToken(new FormData(form).get("token").trim());toast("Proxy endpoint and AI access code saved.")}catch(err){toast(err.message)}};$("#clearAiToken").onclick=()=>{clearAiToken();form.elements.token.value="";toast("AI access code forgotten.")}}
 requestAnimationFrame(drawCharts);
}
function drawCharts(){$$("canvas[data-chart]").forEach(canvas=>{
 const ctx=canvas.getContext("2d"),rect=canvas.getBoundingClientRect(),ratio=window.devicePixelRatio||1,W=rect.width,H=rect.height;if(W<1||H<1)return;
 canvas.width=W*ratio;canvas.height=H*ratio;ctx.scale(ratio,ratio);let type=canvas.dataset.chart, n=page==="progress"?range:7;
 const chartDay=page==="progress"?localDay(new Date()):day;const dates=Array.from({length:n},(_,i)=>shift(chartDay,i-n+1));
 let series=type==="macro"?macros.map(([k,label,color])=>({color,values:dates.map(d=>{let a=selected("foods",d);return a.length?total(a)[k]:null})})):null;let v=dates.map(d=>{if(type==="weight"){let r=state.weights.find(r=>r.day===d);return r?r.kg:null}if(type==="workout"){let a=selected("workouts",d);return a.length?a.reduce((s,r)=>s+r.minutes,0):null}let a=selected("foods",d);return a.length?total(a).calories:null});
 let known=(series?series.flatMap(s=>s.values):v).filter(x=>x!==null);ctx.font="12px system-ui";ctx.fillStyle="#697a70";if(!known.length){ctx.textAlign="center";ctx.fillText("No data in this period",W/2,H/2);return}
 let lo=type==="weight"?Math.min(...known)-.5:0,hi=type==="weight"?Math.max(...known)+.5:Math.max(...known,1)*1.15;
 const left=44,right=14,top=18,bottom=34,ww=W-left-right,hh=H-top-bottom;
 const x=i=>left+(i+.5)*ww/n, y=a=>top+hh*(hi-a)/(hi-lo);
 for(let j=0;j<=4;j++){let p=lo+(hi-lo)*j/4,yy=y(p);ctx.strokeStyle="#e5ebe6";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,yy);ctx.lineTo(W-right,yy);ctx.stroke();ctx.fillStyle="#718078";ctx.textAlign="right";ctx.fillText(fmt(p,type==="weight"?1:0),left-7,yy+4)}
 let labels=Math.min(n,5);for(let j=0;j<labels;j++){let i=Math.round(j*(n-1)/(labels-1));ctx.textAlign="center";ctx.fillStyle="#718078";ctx.fillText(nice(dates[i]),x(i),H-9)}
 if(series){series.forEach(s=>{ctx.strokeStyle=s.color;ctx.fillStyle=s.color;ctx.lineWidth=2.4;ctx.beginPath();let started=false;s.values.forEach((a,i)=>{if(a===null){started=false;return}if(!started){ctx.moveTo(x(i),y(a));started=true}else ctx.lineTo(x(i),y(a))});ctx.stroke();s.values.forEach((a,i)=>{if(a===null)return;ctx.beginPath();ctx.arc(x(i),y(a),3.5,0,2*Math.PI);ctx.fill()})});return}
 if(type==="weight"){ctx.strokeStyle="#34745a";ctx.lineWidth=2.5;ctx.beginPath();let started=false;v.forEach((a,i)=>{if(a===null)return;if(!started){ctx.moveTo(x(i),y(a));started=true}else ctx.lineTo(x(i),y(a))});ctx.stroke();v.forEach((a,i)=>{if(a===null)return;ctx.fillStyle="#34745a";ctx.beginPath();ctx.arc(x(i),y(a),4,0,2*Math.PI);ctx.fill()})}
 else {const bar=Math.min(37,ww/n*.62);v.forEach((a,i)=>{if(a===null)return;ctx.fillStyle=type==="workout"?"#8198cb":"#4e9470";let h=y(lo)-y(a);ctx.fillRect(x(i)-bar/2,y(a),bar,Math.max(1,h))})}
})}
const modal=$("#modal");
let scanControls=null,zxingPromise=null;
function closeModal(){stopCamera();modal.close()}
function stopCamera(){clearInterval(scanTimer);scanTimer=null;if(scanControls){scanControls.stop();scanControls=null}if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}for(const id of ["camera","aiCamera","routineCamera"]){let v=$("#"+id);if(v){v.srcObject=null;v.style.display="none"}}for(const id of ["aiCapture","aiCameraStop","routineCapture","routineCameraStop"]){let button=$("#"+id);if(button)button.hidden=true}for(const id of ["aiCameraStart","routineCameraStart"]){let start=$("#"+id);if(start)start.disabled=false}}
function cameraErrorMessage(err,fallback){return err.name==="NotAllowedError"||err.name==="PermissionDeniedError"?"Camera permission is blocked. Allow camera access for this site in your browser settings, then try again.":err.name==="NotFoundError"?"No camera was found on this device.":err.message||fallback}
function loadZxing(){if(window.ZXingBrowser)return Promise.resolve();if(!zxingPromise)zxingPromise=new Promise((resolve,reject)=>{let script=document.createElement("script");script.src=new URL("./vendor/zxing-browser.min.js",document.baseURI).href;script.onload=()=>window.ZXingBrowser?resolve():reject(Error("Barcode decoder did not load."));script.onerror=()=>reject(Error("Barcode decoder could not load; enter the barcode manually."));document.head.append(script)});return zxingPromise}
function openModal(title,body){stopCamera();$("#modalTitle").textContent=title;$("#modalBody").innerHTML=body;if(!modal.open)modal.showModal()}
$("#closeModal").onclick=closeModal;modal.addEventListener("close",stopCamera);
function input(name,label,value="",type="text",extra=""){return '<label'+(type==="date"?' class="date-field"':"")+'>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>'}
function info(msg,error=false){const b=$("#modalStatus");if(b){b.className="notice"+(error?" error":"");b.textContent=msg;b.hidden=false}}
function submitModal(form,table,transform=p=>p){form.onsubmit=async e=>{e.preventDefault();try{let p=transform(Object.fromEntries(new FormData(form)));await mutate(table,p,"Saved");closeModal()}catch(err){info(err.message,true)}}}
function editFood(table,r=null,initialMethod="manual"){
 let portionBase=null,aiImage=null;
 const title=r?"Edit food":table==="plans"?"Plan food":initialMethod==="barcode"?"Scan or estimate food":"Log food";
 const timeField=table==="foods"?input("time","Time eaten",r?.time||(r? "":localTime()),"time",r?"":"required"):"";
 const fields='<div class="tabs"><button class="active" data-method="manual">Manual / search</button><button data-method="barcode">Barcode</button><button data-method="ai">AI estimate</button></div><div id="method"></div><div hidden id="modalStatus"></div><form id="foodForm"><div class="form-grid">'+input("day","Date",r?.day||day,"date","required")+timeField+'<label class="full">Food name<input name="name" value="'+esc(r?.name||"")+'" required maxlength="160" placeholder="e.g., Chicken and rice"></label>'+input("grams","Portion (g)",r?.grams||100,"number",'step="0.1" min="0.1" required')+input("calories","Calories (kcal)",r?.calories??"","number",'step="0.1" min="0" required')+input("protein","Protein (g)",r?.protein??"","number",'step="0.1" min="0" required')+input("carbs","Carbohydrates (g)",r?.carbs??"","number",'step="0.1" min="0" required')+input("fat","Fat (g)",r?.fat??"","number",'step="0.1" min="0" required')+'<input type="hidden" name="source" value="'+esc(r?.source||"Manual entry")+'"></div><div class="form-actions"><button type="button" class="secondary" data-action="close">Cancel</button><button class="primary">Save '+(table==="plans"?"food":"entry")+'</button></div></form>';
 openModal(title,fields);
 const form=$("#foodForm");
 function fill(food){portionBase=food;for(let key of ["name","grams",...nuts,"source"])form.elements[key].value=food[key];info(food.notes||"Values loaded. Check the portion and nutrition label before saving.")}
 form.elements.grams.addEventListener("input",()=>{if(!portionBase)return;let multiple=+form.elements.grams.value/portionBase.grams;for(let key of nuts)form.elements[key].value=(portionBase[key]*multiple).toFixed(1)});
 nuts.forEach(key=>form.elements[key].addEventListener("input",()=>{portionBase=null}));
 async function lookup(){try{info("Looking up product…");fill(await api("barcode",{code:$("#barcode").value.trim()}))}catch(err){info(err.message,true)}}
 async function startScanner(){
  if(!window.isSecureContext){info("Camera access requires this app to be opened over HTTPS.",true);return}
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){info("This browser cannot access the camera. Open the app in Safari or Chrome and enter the barcode manually if needed.",true);return}
  const video=$("#camera");video.style.display="block";
  try{
   stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
   video.srcObject=stream;await video.play();
   if("BarcodeDetector"in window){
    const supported=await BarcodeDetector.getSupportedFormats(),formats=["ean_13","ean_8","upc_a","upc_e"].filter(value=>supported.includes(value));
    if(formats.length){const detector=new BarcodeDetector({formats});scanTimer=setInterval(async()=>{try{let result=await detector.detect(video);if(result.length){$("#barcode").value=result[0].rawValue;stopCamera();lookup()}}catch{}},450);return}
   }
   await loadZxing();
   const reader=new window.ZXingBrowser.BrowserMultiFormatReader();
   scanControls=await reader.decodeFromStream(stream,video,result=>{if(result){$("#barcode").value=result.getText();stopCamera();lookup()}});
  }catch(err){stopCamera();info(cameraErrorMessage(err,"Camera scan unavailable; enter the barcode manually."),true)}
 }
 async function startAiCamera(){
  if(!window.isSecureContext){info("Camera access requires this app to be opened over HTTPS.",true);return}
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){info("This browser cannot access the camera. Choose an existing photo instead.",true);return}
  $("#aiPhoto").value="";$("#aiPreview").hidden=true;aiImage=null;$("#aiCameraStart").disabled=true;
  const video=$("#aiCamera");video.style.display="block";
  try{
   stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
   video.srcObject=stream;await video.play();
   $("#aiCapture").hidden=false;$("#aiCameraStop").hidden=false;
   info("Frame your meal and tap Capture photo.");
  }catch(err){stopCamera();info(cameraErrorMessage(err,"Camera could not start. Choose an existing photo instead."),true)}
 }
 function captureAiPhoto(){
  try{
   const video=$("#aiCamera"),canvas=document.createElement("canvas"),width=video.videoWidth,height=video.videoHeight;
   if(!width||!height)throw Error("Camera is still starting. Try again in a moment.");
   const scale=Math.min(1,1600/Math.max(width,height));canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
   const context=canvas.getContext("2d");if(!context)throw Error("Could not prepare the captured photo.");
   context.drawImage(video,0,0,canvas.width,canvas.height);
   const image=canvas.toDataURL("image/jpeg",.82);if(image.length>6800000)throw Error("Captured photo is too large. Move closer and try again.");
   aiImage=image;$("#aiPreview").src=image;$("#aiPreview").hidden=false;stopCamera();$("#aiCameraStart").textContent="Retake photo";
   info("Photo captured. Review it and tap Estimate meal.");
  }catch(err){info(err.message||"Could not capture photo.",true)}
 }
 function method(name){
  stopCamera();if(name!=="ai")aiImage=null;$$("[data-method]").forEach(button=>button.classList.toggle("active",button.dataset.method===name));const box=$("#method");
  if(name==="manual"){
   box.innerHTML='<label>Search common foods<input id="foodSearch" placeholder="Search e.g., 90/10 beef, poached egg or rice"></label><div id="foodOptions"></div><p class="hint">Reference values are approximate per 100 g. Cooking, draining, brands, and added oil or butter can change nutrition. Choose raw or cooked entries to match how you weighed the food; add unlisted cooking fats separately. You can also enter package values manually.</p>';
   $("#foodSearch").oninput=event=>{let query=event.target.value.trim().toLowerCase(),terms=query.replace(/[^a-z0-9]+/g," ").trim().split(/\s+/).filter(Boolean),results=terms.length?catalog.filter(food=>{let name=food.name.toLowerCase().replace(/[^a-z0-9]+/g," ");return terms.every(term=>name.includes(term))}).slice(0,12):[];$("#foodOptions").innerHTML=results.length?'<div class="food-options">'+results.map(food=>'<button type="button" class="food-option" data-food="'+catalog.indexOf(food)+'">'+esc(food.name)+'<small>'+fmt(food.calories)+' kcal · P '+fmt(food.protein,1)+' g · C '+fmt(food.carbs,1)+' g · F '+fmt(food.fat,1)+' g per 100 g</small></button>').join("")+'</div>':query?'<p class="hint">No match; use manual entry.</p>':"";$$("[data-food]").forEach(button=>button.onclick=()=>{fill(catalog[+button.dataset.food]);$("#foodSearch").value=catalog[+button.dataset.food].name;$("#foodOptions").innerHTML=""})};
  }
  if(name==="barcode"){
   box.innerHTML='<div class="lookup"><label>Barcode number<input id="barcode" inputmode="numeric" placeholder="UPC / EAN"></label><button class="secondary" id="lookup">Look up</button></div><div class="progress-actions"><button class="secondary" id="cameraStart">Scan with camera</button><button class="secondary" id="cameraStop">Stop camera</button></div><video id="camera" class="camera" autoplay playsinline muted></video><p class="hint">Camera decoding supports Safari and Chrome; enter the digits manually if camera access is unavailable.</p>';
   $("#lookup").onclick=lookup;$("#cameraStop").onclick=stopCamera;$("#cameraStart").onclick=startScanner;
  }
  if(name==="ai"){
   box.innerHTML='<label>Describe your food and portions<textarea id="aiDescription" placeholder="e.g., 150 g cooked chicken, a cup of rice and olive oil"></textarea></label><div class="photo-actions"><button id="aiCameraStart" type="button" class="secondary">Take photo</button><label class="photo-picker">Choose existing photo (optional)<input type="file" id="aiPhoto" accept="image/jpeg,image/png,image/webp" capture="environment"></label></div><video id="aiCamera" class="camera" autoplay playsinline muted></video><div class="progress-actions"><button id="aiCapture" type="button" class="primary" hidden>Capture photo</button><button id="aiCameraStop" type="button" class="secondary" hidden>Stop camera</button></div><img id="aiPreview" class="photo-preview" alt="Captured food photo preview" hidden><p class="hint">AI results are approximate. Your description or photo is sent to Gemini only when you request an estimate.</p><button id="estimate" type="button" class="secondary" '+(!state.ai_configured||!getAiToken()?"disabled":"")+'>'+(!state.ai_configured?"Gemini not configured":!getAiToken()?"Access code needed":"Estimate meal")+'</button>'+(!state.ai_configured?'<p class="hint">The site owner must configure Gemini on the hosting provider.</p>':"");
   $("#aiCameraStart").onclick=startAiCamera;$("#aiCapture").onclick=captureAiPhoto;$("#aiCameraStop").onclick=stopCamera;$("#aiPhoto").onchange=()=>{if($("#aiPhoto").files[0]){aiImage=null;$("#aiPreview").hidden=true;stopCamera();$("#aiCameraStart").textContent="Take photo"}};
   $("#estimate").onclick=async()=>{try{let file=$("#aiPhoto").files[0],image=aiImage;if(file){if(file.size>5*1024*1024)throw Error("Photo must be below 5 MB.");image=await new Promise((resolve,reject)=>{let reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)})}info("Estimating…");$("#estimate").disabled=true;fill(await api("estimate",{description:$("#aiDescription").value,image}))}catch(err){info(err.message,true)}finally{if($("#estimate"))$("#estimate").disabled=false}};
  }
 }
 $$("[data-method]").forEach(button=>button.onclick=()=>method(button.dataset.method));method(initialMethod);submitModal(form,table,p=>({...p,...(r?{id:r.id}:{})}));
}
function workoutExercises(row){return Array.isArray(row.exercises)?row.exercises:row.sets?[{name:row.name,sets:row.sets,reps:row.reps,weight_kg:row.load}]:[]}
function editWorkout(row=null){
 let routineImage=null;
 const strengthRows=workoutExercises(row||{}),cardioRows=Array.isArray(row?.cardio)?row.cardio:[],activityRows=Array.isArray(row?.activities)?row.activities:[];
 const exerciseMarkup=item=>'<div class="workout-entry strength-entry"><label>Exercise<input data-name value="'+esc(item.name||"")+'" required maxlength="120" placeholder="e.g., Bench press"></label><label>Sets<input data-sets type="number" min="1" max="1000" step="1" value="'+Number(item.sets||0)+'" required></label><label>Reps<input data-reps type="number" min="1" max="1000" step="1" value="'+Number(item.reps||0)+'" required></label><label>Weight (kg)<input data-weight type="number" min="0" max="2000" step="0.1" value="'+Number(item.weight_kg??item.load??0)+'" required></label><button type="button" class="danger remove-workout-row">Remove</button></div>';
 const cardioMarkup=item=>'<div class="workout-entry cardio-entry"><label>Cardio type<input data-type value="'+esc(item.type||"")+'" required maxlength="120" placeholder="e.g., StairMaster, stationary bike"></label><label>Minutes<input data-minutes type="number" min="1" max="1440" step="1" value="'+Number(item.minutes||0)+'" required></label><button type="button" class="danger remove-workout-row">Remove</button></div>';
 const activityMarkup=item=>'<div class="workout-entry activity-entry"><label>Activity<input data-name value="'+esc(item.name||"")+'" required maxlength="120" placeholder="e.g., Walking"></label><label>Minutes<input data-minutes type="number" min="1" max="1440" step="1" value="'+Number(item.minutes||0)+'" required></label><button type="button" class="danger remove-workout-row">Remove</button></div>';
 const aiReady=state.ai_configured&&!!getAiToken();
 const body='<div hidden id="modalStatus"></div><form id="workoutForm"><div class="form-grid">'+input("day","Date",row?.day||day,"date","required")+input("minutes","Full workout duration (minutes)",row?.minutes??0,"number",'min="0" max="1440" step="1" required')+'</div><section class="workout-section"><div class="workout-section-head"><h3>Workout</h3><span class="hint">Strength and cardio components</span></div><div class="workout-subsection"><div class="workout-section-head"><h4>Strength</h4><span class="hint" id="exerciseCount">0 exercises</span></div><div id="exerciseList" class="workout-entries"></div><button type="button" class="secondary" id="addExercise">+ Add exercise</button></div><div class="workout-subsection"><div class="workout-section-head"><h4>Cardio</h4></div><div id="cardioList" class="workout-entries"></div><button type="button" class="secondary" id="addCardio">+ Add cardio</button></div></section><section class="workout-section"><div class="workout-section-head"><h3>Daily activity</h3><span class="hint">Separate from workout time</span></div><div id="activityList" class="workout-entries"></div><button type="button" class="secondary" id="addActivity">+ Add daily activity</button></section><section class="workout-section routine-helper"><h3>Add from a routine photo</h3><p class="hint">Take a photo of a written routine or choose one. AI suggestions are not saved until you review and save this form.</p><div class="photo-actions"><button type="button" class="secondary" id="routineCameraStart">Take routine photo</button><label class="photo-picker">Choose routine photo<input type="file" id="routinePhoto" accept="image/jpeg,image/png,image/webp" capture="environment"></label></div><video id="routineCamera" class="camera" autoplay playsinline muted></video><div class="progress-actions"><button type="button" class="primary" id="routineCapture" hidden>Capture photo</button><button type="button" class="secondary" id="routineCameraStop" hidden>Stop camera</button></div><img id="routinePreview" class="photo-preview" alt="Workout routine photo preview" hidden><button type="button" class="secondary" id="analyzeRoutine" '+(aiReady?"":"disabled")+'>'+(aiReady?"Read routine with AI":state.ai_configured?"AI access code needed":"AI not configured")+'</button></section><label class="full">Notes (optional)<textarea name="note" maxlength="500">'+esc(row?.note||"")+'</textarea></label><div class="form-actions"><button type="button" class="secondary" data-action="close">Cancel</button><button class="primary">Save workout</button></div></form>';
 openModal(row?"Edit workout":"Log a workout",body);
 const form=$("#workoutForm"),exerciseList=$("#exerciseList"),cardioList=$("#cardioList"),activityList=$("#activityList");
 const updateExerciseCount=()=>{$("#exerciseCount").textContent=exerciseList.querySelectorAll(".strength-entry").length+" exercises"};
 const addRow=(list,markup,item={})=>{const limit=list===exerciseList?30:20;if(list.childElementCount>=limit){info("That section reached its entry limit.",true);return}list.insertAdjacentHTML("beforeend",markup(item));updateExerciseCount()};
 strengthRows.forEach(item=>addRow(exerciseList,exerciseMarkup,item));cardioRows.forEach(item=>addRow(cardioList,cardioMarkup,item));activityRows.forEach(item=>addRow(activityList,activityMarkup,item));
 $("#addExercise").onclick=()=>addRow(exerciseList,exerciseMarkup);$("#addCardio").onclick=()=>addRow(cardioList,cardioMarkup);$("#addActivity").onclick=()=>addRow(activityList,activityMarkup);
 for(const list of [exerciseList,cardioList,activityList])list.onclick=event=>{if(event.target.closest(".remove-workout-row")){event.target.closest(".workout-entry").remove();updateExerciseCount()}};
 const routineVideo=$("#routineCamera");
 async function startRoutineCamera(){
  if(!window.isSecureContext){info("Camera access requires this app to be opened over HTTPS.",true);return}
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){info("This browser cannot access the camera. Choose an existing photo instead.",true);return}
  $("#routinePhoto").value="";routineImage=null;$("#routinePreview").hidden=true;$("#routineCameraStart").disabled=true;routineVideo.style.display="block";
  try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});routineVideo.srcObject=stream;await routineVideo.play();$("#routineCapture").hidden=false;$("#routineCameraStop").hidden=false;info("Frame the written routine and tap Capture photo.")}
  catch(err){stopCamera();info(cameraErrorMessage(err,"Camera could not start. Choose an existing photo instead."),true)}
 }
 function captureRoutinePhoto(){
  try{const width=routineVideo.videoWidth,height=routineVideo.videoHeight;if(!width||!height)throw Error("Camera is still starting. Try again in a moment.");const scale=Math.min(1,1600/Math.max(width,height)),canvas=document.createElement("canvas");canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);const context=canvas.getContext("2d");if(!context)throw Error("Could not prepare the captured photo.");context.drawImage(routineVideo,0,0,canvas.width,canvas.height);routineImage=canvas.toDataURL("image/jpeg",.82);if(routineImage.length>6800000)throw Error("Photo is too large. Move closer and try again.");$("#routinePreview").src=routineImage;$("#routinePreview").hidden=false;stopCamera();$("#routineCameraStart").textContent="Retake photo";info("Routine photo captured. Ask AI to read it, then review the entries.")}
  catch(err){info(err.message||"Could not capture photo.",true)}
 }
 $("#routineCameraStart").onclick=startRoutineCamera;$("#routineCapture").onclick=captureRoutinePhoto;$("#routineCameraStop").onclick=stopCamera;
 $("#routinePhoto").onchange=async()=>{try{const file=$("#routinePhoto").files[0];if(!file)return;routineImage=null;$("#routinePreview").hidden=true;if(file.size>5*1024*1024){$("#routinePhoto").value="";info("Photo must be below 5 MB.",true);return}routineImage=await new Promise((resolve,reject)=>{let reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error("Could not read the selected photo."));reader.readAsDataURL(file)});$("#routinePreview").src=routineImage;$("#routinePreview").hidden=false;stopCamera();$("#routineCameraStart").textContent="Take routine photo"}catch(err){info(err.message,true)}};
 $("#analyzeRoutine").onclick=async()=>{const button=$("#analyzeRoutine");try{if(!routineImage)throw Error("Take or choose a routine photo first.");button.disabled=true;info("Reading the routine…");const result=await api("estimate",{task:"workout",image:routineImage});if(!result||!Array.isArray(result.strength)||!Array.isArray(result.cardio)||!Array.isArray(result.activities))throw Error("AI returned an invalid routine. Try a clearer photo or enter it manually.");if(!Number(result.total_minutes)&&!result.strength.length&&!result.cardio.length&&!result.activities.length)throw Error("No workout details were readable. Try a clearer photo or enter the workout manually.");for(const item of result.strength)addRow(exerciseList,exerciseMarkup,item);for(const item of result.cardio)addRow(cardioList,cardioMarkup,item);for(const item of result.activities)addRow(activityList,activityMarkup,item);if(!Number(form.elements.minutes.value)&&Number.isFinite(Number(result.total_minutes)))form.elements.minutes.value=Number(result.total_minutes);info((result.notes?String(result.notes)+" ":"")+"AI suggestions added. Review every field and save when ready.")}
  catch(err){info(err.message||"Could not read workout routine.",true)}finally{button.disabled=!aiReady}};
 form.onsubmit=async event=>{event.preventDefault();try{const exercises=[...exerciseList.querySelectorAll(".strength-entry")].map(item=>({name:item.querySelector("[data-name]").value.trim(),sets:Number(item.querySelector("[data-sets]").value),reps:Number(item.querySelector("[data-reps]").value),weight_kg:Number(item.querySelector("[data-weight]").value)})),cardio=[...cardioList.querySelectorAll(".cardio-entry")].map(item=>({type:item.querySelector("[data-type]").value.trim(),minutes:Number(item.querySelector("[data-minutes]").value)})),activities=[...activityList.querySelectorAll(".activity-entry")].map(item=>({name:item.querySelector("[data-name]").value.trim(),minutes:Number(item.querySelector("[data-minutes]").value)})),minutes=Number(form.elements.minutes.value),cardioMinutes=cardio.reduce((sum,item)=>sum+item.minutes,0);if(!exercises.length&&!cardio.length&&!activities.length)throw Error("Add a strength exercise, cardio session, or daily activity.");if(exercises.some(item=>!item.name)||cardio.some(item=>!item.type)||activities.some(item=>!item.name))throw Error("Fill in each exercise and activity name.");if((exercises.length||cardio.length)&&minutes<1)throw Error("Enter the full workout duration.");if(cardioMinutes>minutes)throw Error("Cardio time cannot exceed the full workout duration.");const name=[...exercises.map(item=>item.name),...cardio.map(item=>item.type)].filter(Boolean).join(" + ")||activities.map(item=>item.name).join(" + ")||"Daily activity";await mutate("workouts",{day:form.elements.day.value,name:name.slice(0,160),minutes,exercises,cardio,activities,note:form.elements.note.value,...(row?{id:row.id}:{})},"Workout saved");closeModal()}catch(err){info(err.message,true)}};
}
function editOther(table,r=null){let weight=table==="weights";openModal(weight?(r?"Edit weigh-in":"Weekly weigh-in"):"Log a record",'<div hidden id="modalStatus"></div><form id="recordForm"><div class="form-grid">'+input("day","Date",r?.day||day,"date","required")+(weight?input("kg","Weight (kg)",r?.kg??"","number",'required min="1" step="0.01"'):"")+'<label class="full">Notes (optional)<textarea name="note" maxlength="500">'+esc(r?.note??"")+'</textarea></label></div>'+(weight?'<p class="hint">Logging a measurement does not automatically change your calorie target.</p>':"")+'<div class="form-actions"><button type="button" class="secondary" data-action="close">Cancel</button><button class="primary">Save</button></div></form>');submitModal($("#recordForm"),table,p=>({...p,...(r?{id:r.id}:{})}))}
async function action(a){try{let [kind,table,id]=a.split(":");if(names[kind])return navigate(kind);if(kind==="close")return closeModal();if(kind==="add"){if(["foods","plans"].includes(table))return editFood(table);if(table==="workouts")return editWorkout();return editOther(table)}if(kind==="edit"){let r=state[table].find(x=>x.id===+id);if(["foods","plans"].includes(table))return editFood(table,r);if(table==="workouts")return editWorkout(r);return editOther(table,r)}if(kind==="delete"){if(confirm("Delete this entry?"))await mutate("delete",{table,id:+id},"Deleted");return}if(kind==="plan-log"){await mutate("plan-log",{id:+table},"Moved to food diary");return}if(kind==="adjustment"){await mutate("adjustment",{},"Personal calorie estimate adjusted");return}if(kind==="demo"){await mutate("demo",{},"Sample data added");return}if(kind==="clear-demo"){if(confirm("Remove only records labeled as demo data?"))await mutate("clear-demo",{},"Sample data removed")}}catch(e){fail(e)}}
document.addEventListener("click",e=>{let b=e.target.closest("[data-action]");if(b)action(b.dataset.action)});
$$("nav button").forEach(b=>b.onclick=()=>navigate(b.dataset.page));$("#demoButton").onclick=()=>action("demo");$("#day").onchange=e=>{if(e.target.value){day=e.target.value;render()}};$("#prevDay").onclick=()=>{day=shift(day,-1);render()};$("#nextDay").onclick=()=>{day=shift(day,1);render()};
window.addEventListener("hashchange",()=>{const p=pageFromHash(location.hash.slice(1));if(p!==page){page=p;render()}});window.addEventListener("resize",()=>requestAnimationFrame(drawCharts));
(async()=>{try{[state,catalog]=await Promise.all([api("state"),api("catalog")]);page=pageFromHash(location.hash.slice(1));render()}catch(e){$("#content").innerHTML='<div class="notice error">'+esc(e.message)+'</div>'}})();
let installPrompt=null;
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event;$("#installApp").hidden=false});
$("#installApp").onclick=async()=>{if(!installPrompt){toast("On iPhone or iPad, tap Share, then Add to Home Screen.");return}installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$("#installApp").hidden=true};
window.addEventListener("appinstalled",()=>{$("#installApp").hidden=true;toast("Get Jacked MF added to your home screen.")});
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
