"""Generate a standalone Android search asset from the referenced public food files."""
from pathlib import Path
from zipfile import ZipFile
import csv,re,json,sys,subprocess,io
HERE=Path(__file__).resolve().parent
DATA=Path(sys.argv[1])
DATA.mkdir(exist_ok=True)
def get(name,url):
    dest=DATA/name
    if not dest.exists():subprocess.run(['curl','--fail','-sSL',url,'-o',str(dest)],check=True)
    return dest
def read(z,f,enc='utf-8-sig'):
    match=next(n for n in z.namelist() if n.endswith(f))
    with z.open(match) as src:
        yield from csv.DictReader(io.TextIOWrapper(src,encoding=enc,errors='replace',newline=''))
usazip='FoodData_Central_survey_food_csv_2024-10-31.zip'
us=ZipFile(get(usazip,'https://fdc.nal.usda.gov/fdc-datasets/'+usazip))
ca=ZipFile(get('canada.zip','https://www.canada.ca/content/dam/hc-sc/migration/hc-sc/fn-an/alt_formats/zip/nutrition/fiche-nutri-data/cnf-fcen-csv.zip'))
nut={208:'kcal',203:'protein',205:'carbs',204:'fat',291:'fibre',269:'sugar',307:'sodium',606:'satFat',605:'transFat',601:'cholesterol',306:'potassium',301:'calcium',303:'iron',304:'magnesium',305:'phosphorus',309:'zinc',320:'vitaminA',404:'vitaminB1',405:'vitaminB2',406:'vitaminB3',410:'vitaminB5',415:'vitaminB6',418:'vitaminB12',401:'vitaminC',328:'vitaminD',323:'vitaminE',430:'vitaminK',417:'folate',262:'caffeine',255:'water',645:'monoFat',646:'polyFat',539:'addedSugar'}
codes={int(r['NutrientID']):int(r['NutrientCode']) for r in read(ca,'NUTRIENT NAME.csv','cp1252') if r['NutrientCode'].isdigit()}
index={}; numbers={}; portions={}
def food(key,id,name):
    index[key]=(id,re.sub(r'\s+',' ',name.strip()))
    numbers[key]={}
    portions[key]=[]
for r in read(us,'/food.csv'):
    if (r['food_category_id']!='9999' or r['fdc_id']=='2708489') and not re.search(r'human milk|milk, human|human breast|for infant|infant formula|for baby|baby food|babyfood|not a food|breast milk|as ingredient',r['description'],re.I):
        n=int(r['fdc_id']);food(n,n,r['description'])
for r in read(ca,'FOOD NAME.csv','cp1252'):
    if r['FoodGroupID']!='3' and r['FoodCode'].isdigit() and len(r['FoodDescription'])>1:
        food(int(r['FoodID']),-int(r['FoodCode']),r['FoodDescription'])
def number(key,code,value):
    if key in index and code in nut and value and float(value)>=0:
        numbers[key][nut[code]]=float(value)
for r in read(us,'/food_nutrient.csv'):
    number(int(r['fdc_id']),int(r['nutrient_id']),r['amount'])
for r in read(ca,'NUTRIENT AMOUNT.csv','cp1252'):
    number(int(r['FoodID']),codes.get(int(r['NutrientID'])),r['NutrientValue'])
for r in read(us,'/food_portion.csv'):
    key=int(r['fdc_id'])
    if key in index and float(r['gram_weight'])>0:
        portions[key].append((int(r['seq_num']),r['portion_description'].strip(),float(r['gram_weight'])))
measures={r['MeasureID']:r['MeasureDescription'] for r in read(ca,'MEASURE NAME.csv','cp1252')}
for r in read(ca,'CONVERSION FACTOR.csv','cp1252'):
    key=int(r['FoodID'])
    if key in index and float(r['ConversionFactorValue'])>0:
        portions[key].append((1,measures.get(r['MeasureID'],''),round(float(r['ConversionFactorValue'])*100,2)))
featured={}
for line in (HERE/'portions.txt').read_text().splitlines():
    if line and not line.startswith('#'):
        k,g,unit,name,alias=line.split('|',4)
        featured[int(k)]=(float(g),unit,name,alias)
def tidy(n):
    return int(n) if n==int(n) else round(n,5)
rows=[]
def add(key):
    if not key in index or 'kcal' not in numbers[key]:return
    source,name=index[key]; alias=''; unit='100 g'; grams=100; cup=0
    opts=sorted(portions[key])
    if source>0:
        for _,u,g in opts:
            if re.match(r'^1 cup\b',u) and 'dry, yield' not in u and not cup:cup=g
        if not cup:
            for _,u,g in opts:
                if u=='1 tablespoon':cup=g*16
                elif u=='1 teaspoon':cup=g*48
        clean=[(u,g) for _,u,g in opts if u.startswith('1 ') and not re.search(r'NS |NFS|cubic inch|surface inch|linear inch|, dry|yields|after cooking|unit of|^1 oz|quantity|\(.*\)|^1 fl oz',u,re.I) and len(u)<32 and g>=1]
        for u,g in clean:
            if g>0:
                unit,grams=u,g;break
    else:
        for _,u,g in opts:
            if u=='250ml':cup=g*240/250
        # Canadian 250 mL measures are distinct from US cups in the survey.
    if key in featured:grams,unit,name,alias=featured[key]
    nd=[tidy(numbers[key][k]) if k in numbers[key] else None for k in nut.values()]
    while nd and nd[-1]==None:nd.pop()
    name=re.sub(r'\bNFS\b','unspecified',name)
    name=re.sub('NS as to','unspecified',name)
    rows.append([source,name,unit,tidy(grams),alias,tidy(cup)]+nd)
for k in featured:
    assert k in index and 'kcal' in numbers[k],k
    add(k)
for k in index:
    if k not in featured:add(k)
# Recipes deliberately describe approximations. Only nutrients present in all ingredients are summed.
recipes=[
  ('Chicken kottu roti (estimate)','kottu|kothu|kothu roti|kothu parotta|kottu roti|chicken kottu',[(2707715,140),(2705968,80),(2707158,55),(2709773,40),(2709660,25),(2709795,20),(2706437,50),(2710186,6)]),
  ('Butter chicken (estimate)','murgh makhani|butter chicken',[(2705968,105),(2709722,75),(2705597,35),(2710155,14),(2709795,20),(2705419,20)]),
  ('Chicken tikka masala (estimate)','chicken tikka|tikka masala|chicken tikka masala',[(2705968,120),(2709722,100),(2705419,40),(2705597,18),(2709795,20),(2710186,7)]),
  ('Chana masala (estimate)','chole|chana masala|chickpea curry',[(2707416,125),(2709722,70),(2709795,35),(2710186,6)]),
  ('Protein shake with 2% milk (estimate)','protein shake|whey shake',[(502447,30),(2705386,244)]),
  ('Greek yogurt protein bowl (estimate)','protein bowl|yogurt bowl',[(2705424,175),(502447,30),(2709275,60)]),
  ('Chicken shawarma rice bowl (estimate)','chicken shawarma|shawarma rice|chicken and rice bowl',[(2705968,120),(2708408,185),(2707402,35),(2705423,45),(2709784,35),(2710186,8)]),
  ('Chicken, rice & broccoli (estimate)','chicken rice broccoli|chicken breast rice broccoli',[(2705968,135),(2708408,200),(2709645,100),(2710186,14)]),
  ('Spaghetti with tomato sauce (estimate)','spaghetti marinara|pasta marinara|spaghetti with tomato sauce',[(2708357,160),(2709745,100)]),
]
for name,aliases,rec in recipes:
    grams=sum(g for k,g in rec)
    ns=[round(sum(numbers[k][n]*g for k,g in rec)/grams,5) if all(n in numbers[k] for k,g in rec) else None for n in nut.values()]
    rows.append([0,name,'1 serving',grams,aliases,0]+ns)
def compact(obj): return json.dumps(obj,separators=(',',':'),ensure_ascii=True)
script=(HERE/'search.js').read_text()
script=script.replace('/*KEYS*/[]',compact(list(nut.values()))).replace('/*ROWS*/[]',compact(rows)).replace('/*MENUS*/[]',(HERE/'menus.json').read_text().strip()).replace('/*FEATURED*/0',str(len(featured)))
target=HERE/'../../app/src/main/assets/foods.js'
target.write_text(script)
print('Wrote',len(rows),'entries with',len(featured),'kitchen portions and',len(json.loads((HERE/'menus.json').read_text())),'restaurant items.')
