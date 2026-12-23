/* FoodRings. Related choices for user review. No network or invented nutrient data. */
(function () {
  'use strict';
  // Each row maps a set of names to one or more searchable food descriptions.
  // A similar recipe or ingredient is not an identification of the photographed food.
  const terms = `
rice pilaf|chicken biryani|biryani meat : machboos,majboos,makboos,machbous,kabsa,kabseh,kabsa rice,mandi,maqluba,quzi,galinhada,chicken over rice,arroz con pollo,plov
chicken biryani|biryani meat|biryani vegetables : biryani,biriyani,briyani,biryanee,biryani rice,hyderabadi biryani,chicken biriyani,dam biryani,dum biryani
biryani meat|rice pilaf : mutton biryani,goat biryani,lamb biryani,beef biryani
biryani vegetables|rice pilaf : vegetable biryani,veg biryani,veg pulao,vegetarian biryani
rice pilaf|rice : pulao,pulav,pilau,tehri,tahri,pilaf,vangibath,puliyogare,chitranna,lemon rice,jollof,arroz,nasi,riso,paella,risotto,jeera rice,arroz con gandules
rice beans|lentil curry with rice : koshari,kushari,waakye,mujadara,khichdi,kichadi,khichri,pongal
rice|rice pilaf : rice,jasmine,basmati,sticky rice,sekihan,ketupat,lontong,kateh,kiribat,kiribath,puttu,congee,jook,zosui,chazuke,onigiri,cifantuan,xoi
chicken curry with rice|vegetable curry with rice|lentil curry with rice : curry rice,rice curry,curry with rice,rice and curry,thali,sadhya,hainanese curry rice
fried rice|chicken fried rice : fried rice,chahan,nasi goreng,arroz chaufa,omurice,khao pad
chicken fried rice|chicken rice : chicken rice,chicken and rice,hainanese chicken rice,oyakodon,teriyaki chicken bowl
chicken shawarma|gyro : shawarma,shawerma,shwarma,sharwama,chicken shawarma,shavarma,chicken over fries,chicken on the rocks,chicken on the sticks
gyro|beef kabob : gyro,gyros,doner,donair,doner kebab,shawarma wrap,beef shawarma
falafel|hummus : falafel,taameya,falafel wrap
pita|naan : khubz,pita,pitta,manakish,yufka,piadina,flatbread
beef kabob|chicken kabob : kebab,kabab,kebap,kabob,shish,shashlik,souvlaki,kofta,kefta,satay,sate,suya,espetada,cevapi,arrosticini,frigărui,mititei
chicken kabob|grilled chicken : chicken kebab,chicken tikka,tandoori chicken,yakitori,shish tawook,shish taouk,peri peri,jerk chicken,kai yang,pollo asado,chicken satay
butter chicken|chicken tikka masala : murgh makhani,butter chicken,chicken makhani,tikka masala
chicken curry|vegetable curry|beef curry : curry,red curry,yellow curry,green curry,kaeng,gulai,korma,madras,vindaloo,karahi,jalfrezi
chicken curry|chicken curry with rice : chicken curry,murgh,murg,kozhi,kukul mas,ayam masak merah,kadai chicken,chicken korma,xacuti,pasanda
beef curry|beef curry with rice : beef curry,mutton curry,lamb curry,goat curry,rogan josh,rendang,nihari
fish curry|fish curry with rice : fish curry,amok trey,meen curry,malu curry,malabar fish
vegetable curry|vegetable curry with rice : veg curry,vegetable curry,aloo gobi,aloo matar,khatkhate,santula,kootu,poriyal,bhaji,kurma
chana masala|chickpeas : chole,chhole,chana,channa,kadala,ghugni,garbanzo,chole bhature,chole masala
lentil curry|lentil curry with rice|lentils : dal,dahl,dhal,daal,daal makhani,dal makhani,parippu,masoor,dal tadka,dal fry,toor dal
sambar|lentil curry : sambar,sambhar,saambaar
palak paneer|paneer : paneer,saag,spinach paneer,shahi paneer,matar paneer,paneer tikka
kottu|roti : kothu,koththu,kothu roti,kottu roti,kothu parotta,koththu roti,chicken kottu,kottu
roti|paratha : roti,chapati,chapatti,chapathi,phulka,bhakri,pathiri,khakhra,tandoori roti,rumali roti,pol roti,akki roti,thalipeeth,parotta,parantha,aloo paratha,poli,puran poli
paratha|fried bread : paratha,roti canai,puri,poori,luchi,bhatura,sabaayad,bakarkhani,murtabak
naan|roti : naan,naan bread,garlic naan,kulcha
dosa|dosa with filling : dosa,thosai,dosai,masala dosa,uttapam,uttappam,hopper,hoppers,appam,aappam,injera,lahoh,neer dosa,adai
samosa|fried bread : samosa,sambusa,sambousek,kachori,pakora,pakoda,vada,vadai,medu vada,bonda,bhajia,punugulu
rice pudding|custard : rice pudding,kheer,payasam,kiribath pudding,doodhpak,champorado,teurgoule,arroz con leche,phirni,risalamande
sweet rice|rice pudding : mango sticky rice,lemang,kalamay,suman,sticky rice pudding,yaksik,bibingka
chicken noodle|ramen bowl : chicken noodle,ramen,udon,thukpa,lamian,banmian,soba,mee soup
rice noodles cooked|pho : rice noodles,vermicelli,sevai,idiyappam,string hoppers,pho,banh cuon,mixian,liangpi,naengmyeon,hu tieu,mee hoon
pad thai|rice noodles cooked : pad thai,phad thai,phat thai,pad see ew,drunken noodles,char kway teow,kwetiau,pad kee mao,japchae
cooked pasta|rice noodles cooked : noodles,noodle,yakisoba,chow mein,lo mein,mie,mee,stir fried noodles,hakka noodles,dan dan noodles,zhajiangmian
wonton steamed|dumpling : dumplings,dumpling,gyoza,jiaozi,momo,momos,bao,baozi,xiaolongbao,shumai,siu mai,dim sum,potsticker,mandu,wonton,khinkali,nikuman,manti,pierogi,kalduny,chuchvara,knodel
sushi|rice : gimbap,kimbap,maki,nigiri,omakase,temaki,sushi,poke,tekkadon,poke bowl
tofu|tofu fried : tofu,tahu,doufu,dofu,douhua,hiyayakko,agedashi dofu,mapo tofu
fried chicken|chicken nugget : fried chicken,ayam goreng,karaage,chicken tenders,chicken strips,chicken pakora,popcorn chicken,chicken schnitzel,laziji
pork roast|pork chop : pork,pork belly,bossam,kakuni,siu yuk,tonkatsu,katsudon,jokbal,schweinshaxe,carnitas,babi panggang
ground beef|beef steak : keema,qeema,picadillo,beef,beef patty,kitfo
beef steak|stir fry beef : steak,carne asada,bistek,bulgogi,churrasco,yakiniku,bo luc lac,barbacoa
beef sausage|pork sausage : sausage,kielbasa,chorizo,merguez,bratwurst,andouille,boudin,botifarra,chistorra,frikandel,naem
hot dog : hot dog,hotdog,wiener,frankfurter,texas tommy
hamburger|cheeseburger : burger,hamburger,cheeseburger,pljeskavica,smash burger
chicken sandwich : chicken sandwich,chicken burger,chicken wrap
cheese sandwich|chicken sandwich : sandwich,panini,smorrebrod,torta sandwich,monte cristo,toastie,submarine sandwich
burrito|tortilla : wrap,burrito,chimichanga,quesarito,frankie,kathi roll
tortilla|taco beef : taco,tacos,taquito,gordita,huarache,sope,tlacoyo,memela,tlayuda
tortilla|tortilla chips : tostada,nachos,totopo,chilaquiles
cheese pizza|pepperoni pizza : pizza,pizza pie,pizza slice,neapolitan,margherita,flatbread pizza,flammekueche
poutine|french fries : poutine,loaded fries,cheese fries,fries and gravy
french fries|baked potato : fries,frite,frites,french fries,potato wedges,home fries
potato mashed|baked potato : potato,potatoes,champ,colcannon,stoemp,stamppot,aligot,truffade
potato pancake|hash brown : rosti,latkes,boxty,hash browns,patatnik
grilled chicken|barbecue chicken : chicken,pollo,ayam,gai,grilled chicken,roast chicken,rotisserie chicken,suya chicken
baked fish|fish fried : fish,bacalhau,baccalà,cod,masgouf,lutefisk,white fish
shrimp|shrimp fried : shrimp,prawns,prawn,scampi,ebi
fish stew|fish soup : bouillabaisse,ukha,fish stew,caldeirada,psarosoupa,matelote,buridda
soup vegetable|chicken soup : soup,broth,consomme,sop,caldo,chorba,ciorba,guk,shchi,minestrone,vegetable stew
soup lentil|bean soup : lentil soup,harira,lablabi,fasolada,pasulj,revithia
baked beans|bean soup : beans,rajma,lobio,feijao,frijoles,caparrones,feijoada
garden salad|caesar salad : salad,lettuce,veggie salad,fattoush,kachumbari,lalab,namul,asinan,curtido,kosambari
fried egg : fried egg
scrambled egg|fried egg : omelette,omelet,egg,eggs,shakshouka,menemen,skillet eggs
cooked pasta|spaghetti tomato : spaghetti,pasta,rigatoni,rotini,penne,linguine,fusilli,macaroni,fusi,garganelli,tagliatelle,pizzoccheri,malloreddus,gnocchi
pasta with cream sauce|cooked pasta : carbonara,alfredo,creamy pasta,cream pasta,fettuccine alfredo
lasagna|ravioli : lasagne,lasagna,cannelloni,pastitsio
ravioli|dumpling : ravioli,pansotti,tortellini,maultasche,agnolotti
cornmeal|grits : polenta,cornmeal,ugali,nshima,nsima,pap,mamaliga,angu,akple,kačamak,ogi,kenkey
oatmeal|cooked oats : oats,hot cereal,porridge,oatmeal,overnight oats,muesli
white bread|whole wheat bread : bread,loaf,manchet,baguette,bolillo,pistolette,fougasse,potbrood
cream cheese|cheddar cheese : cheese,queso,fromage
pancake|crepe : pancakes,pancake,crepe,pannenkoek,poffertjes,palatschinke,baghrir,jianbing,ploye,blini,flaskpannkaka,malpua
fried bread|doughnut : youtiao,frybread,sfenj,lokma,beignet,langos,mekitsa,puff puff,bambalouni,vetkoek,oliebol,krofne,fritule,donut,doughnut,berliner,cronut,paczki
cheese pastry|pastry : borek,khachapuri,tiropita,banitsa,cheese pie,cheese bun
pastry|baklava : pastry,strudel,kanafeh,kunafa,galaktoboureko,bougatsa,pastilla,danish,kringle,briouat,sarburma
sponge cake|cake : paska,cake,torte,torta,babka,castella,panettone,cozonac,basbousa,barmbrack,kulich,tsoureki,kladdkaka,gugelhupf
sugar cookie|wafer : biscuit,cookie,cookies,biscotti,ghoriba,koulourakia,speculaas,kwarezimal,amaretti,snickerdoodle,stroopwafel,macaron
pie apple|pie cherry : pie,tart,tarte,cobbler,vlaai,fruit pie
custard|rice pudding : custard,pudding,flan,creme brulee,panna cotta,watalappam,basundi,rabri,muhallebi,haupia,rozata,flummery
ice cream|frozen yogurt : ice cream,gelato,sundae,kulfi,falooda,sorbetes,soft serve
plain greek yogurt|yogurt : yogurt,yoghurt,curd,dahi,raita,cacik,tzatziki,skyr
whey protein|protein shake : protein powder,protein shake,whey,protin,protein,nutter butter protein,protien
coffee latte|coffee : coffee,latte,cappuccino,espresso,flat white,cafe
black tea|milk tea : tea,chai,masala chai,chai latte,milk tea
`;
  const parts = `
rice|chicken curry|vegetable curry : lamprais,lamprice,sri lankan lamprais
rice|lentils : idli,idly,iddli,idli sambar,appe,paniyaram,kuzhi paniyaram,ponganalu
rice|raw mango : mango sticky rice
potato mashed|cooked chickpeas : chaat,pani puri,aloo tikki,pav bhaji
chickpeas|lentils : dhokla,shiro,misal,jhunka,panelle
rice|salmon : poke salmon,salmon poke,salmon rice bowl
rice|tuna : tuna poke,tuna rice bowl
rice|egg : tamago kake gohan,omurice
rice|chicken : chicken bowl,arroz con pollo,chicken and rice
rice|ground beef : gyudon,beef bowl
rice|pork roast : katsudon
rice|shrimp : seafood rice,paella
rice|coconut milk : coconut rice,nasi lemak,kiribath,puttu,appam
rice noodles cooked|chicken : chicken pho,pho ga
rice noodles cooked|beef steak : pho bo,beef pho
chicken|pita|hummus : chicken shawarma wrap,shawarma pita,falafel and chicken
meatballs meat|cooked pasta : spaghetti meatballs,spaghetti and meatballs
pasta with cream sauce|grilled chicken : chicken alfredo
cooked pasta|canned tomato sauce : vodka pasta,rigatoni vodka
garden salad|grilled chicken : chicken salad bowl,chicken caesar
spinach|paneer : saag paneer,palak paneer
paneer|canned tomato sauce : paneer butter masala,shahi paneer
roti|vegetable curry : veg kottu,vegetable kothu
roti|fried egg : egg kottu,egg kothu
lentils|rice : lentil rice,rice and dal,khichdi
rice|salmon|avocado : sushi bowl
pita|hummus : hummus pita
bread|cheddar cheese : cheese toast
egg|pancake : okonomiyaki,pajeon
chickpeas|yogurt : dahi vada,dahi puri
vegetable curry|cooked chickpeas : veg thali
chicken|rice|broccoli : chicken rice broccoli,chicken and rice bowl
oatmeal|milk : oats with milk
greek yogurt|whey protein : yogurt and protein,protein yogurt,nutter butter protein and yogurt
`;
  // Regional names are explicit. Keep these out of one-edit correction so a
  // short transliteration in another language cannot hijack a spelling search.
  // A cooked analogue can suggest a recipe. A staple on its own is only a part.
  const regionalRecipes = `
stew beef|beef stew with potatoes : goulash,gulyás,gulyásleves,gulasz,carbonade flamande,carbonnade flamande,hachee,kaldereta,caldereta,ropa vieja,boeuf bourguignon,beef bourguignon,niku jaga,nikujaga,beef mechado,stifado
stew lamb|stew beef : dimlama,yahni,yakhni stew,shab deg,birria,tajine,tagine,keema stew,mrouzia,kuurdak,ghormeh sabzi,qormeh sabzi,gheimeh,gheymeh,chanakhi,chakapuli,key wat
stew lamb : fårikål,irish lamb stew,tongseng,piti
beef stew with potatoes : lapskaus,pichelsteiner,cawl,baeckeoffe,bosanski lonac
stew pork : afelia,thịt kho tàu,thit kho,thit kho trung,cochinita pibil,chilorio,tochitură,pork adobo,adobong baboy,lechon paksiw
chicken stew : coq au vin,kedjenou,dak-bokkeum-tang,dakdoritang,ostropel,chicken yassa,poulet yassa,yassa poulet,moambe chicken,moambe,doro wat,doro wot,chicken adobo,adobong manok,galinha à portuguesa,chicken fricassee
chicken curry : kombdi vade,galinha à africana,kukul mas curry,kukulmas curry,kozhi kuzhambu,kodi kura,murghi ka salan
vegetable curry : usal,dum aloo,aloo dum,sayur lodeh,aloo baingan,malai kofta,avial,aviyal,pavakkai curry,vegetable kurma,veg korma
fish curry|fish stew : machher jhol,macher jhol,mas riha,asam pedas,moqueca,goan fish curry,maach er jhol
fish stew : calulu,bagnun,caldillo de perro,maeun-tang,maeuntang,chueo-tang,zarzuela de mariscos
fish soup : tekwan,fugu chiri
chicken soup|chicken rice ready to serve : samgye-tang,samgyetang,soto ayam,chikhirtma,avgolemono
chicken soup : soto,tom kha kai,tom kha gai,tom kha chicken
beef soup|beef broth ready to serve : seolleongtang,seol leong tang,galbi-tang,galbitang,konro,empal gentong,kharcho,soto sapi,sop buntut,pho broth
soup vegetable : sayur asem,acquacotta,garmugia,gazpacho verde,vegetable potage
tomato soup : salmorejo,porra antequerana,zoque
potato soup : vichyssoise,caldo verde
bean soup : brenebon,minestra di ceci,olla podrida,ollada,ribollita,maneštra,fabada asturiana,cassoulet,cocido montañés,fabes con almejas
baked beans|bean soup : gigandes plaki,gigantes plaki,tavče gravče,fasole cu cârnați
pickled vegetables : tsukemono,pao cai,murături,achar,achaar,atchara
pickled herring : rollmops
smoked salmon : gravlax,gravad lax
kimchi : dongchimi,kimchee,gimchi
meatballs meat : köttbullar,kottbullar,frikadeller,frikkadel,smyrna meatballs,meatcake,albóndigas,albondigas en salsa,polpette
pork roast : char siu,cha siu,char siew,chashu,flæskesteg,al pastor,suckling pig,lechon,lechón asado,poc chuc,siu mei pork
fried pork chop : kotlet schabowy,schnitzel,schweineschnitzel
ham : jamón,jamón ibérico,jamón serrano,jambon persillé,stuffed ham,prosciutto
salami : fuet,ciauscolo,landjäger,skilandis
pork sausage : falukorv,prinskorv,fläskkorv,medisterpølse,isterband,cudighi,loukaniko,debrecener,sai ua,sai oua,chả lụa,sheftalia
beef sausage : boerewors,boerie
beef jerky : kilishi,cecina,bakkwa,bak kwa,machaca
beef steak|stir fry beef : selat solo,sauerbraten,vanillerostbraten,chislic,tafelspitz,nuea phat phrik,bò nướng lá lốt
beef kabob|chicken kabob : sosatie,spiedie,shishlik,seekh kabab,seekh kebab,koobideh,kubideh,chapli kebab
steak sandwich : cheesesteak,philly cheesesteak,philly cheese steak,tantuni
cheese sandwich : carrozza,mozzarella in carrozza,welsh rarebit
submarine sandwich|steak sandwich : po' boy,poboy,muffuletta,muffaletta,mitraillette,cemita
cheeseburger : jucy lucy,juicy lucy
hot dog : dodger dog,hamdog
cheese pizza : stromboli,sardenara,pissaladière
tortilla|taco beef : chalupa,chalupas,salbute,panucho,gringas,entomatada,quesabirria
fried rice : nam khao,com chien,cơm rang,khao phat,yangzhou chao fan
rice pilaf : takikomi gohan,kamameshi,spanakorizo,kabuli palaw,kabuli pulao,qabuli palau,arroz con verduras
rice beans : hoppin' john,hoppin john,moros y cristianos,gallo pinto,arroz con frijoles,baião de dois,arroz con habichuelas
cake made with glutinous rice : mochi,daifuku,daifuku mochi,gyūhi,dango,hanabiramochi,chapssal-tteok,tteok,teok,nian gao,niangao,kiritanpo,lo mai chi,gyuhi,erkuai,tangyuan,tang yuan,gyungdan,kyongdan
sweet rice : palitaw,seri muka,sapin-sapin,kralan,sanna,patoleo,puto
rice noodles cooked : lai fun,shahe fen,ho fun,bánh canh,rat na,rad na,misua,meeshay,nan gyi thohk,mont di,bún ốc
pad thai|rice noodles cooked : phat si-io,phat si io,pad si ew,pad see ew noodles,mee krob,mi krop
pho|rice noodles cooked : bún bò huế,bun bo hue soup,bún riêu,bun rieu cua,nam ngiao
chicken noodle : khao soi,khao soy,ohn no khao swè,kal-guksu,kalguksu,janchi-guksu,champon
cooked pasta : spätzle,spaetzle,pizokel,halušky,schupfnudel,mlinci,kesme,cumian,youmian,hiyashi chūka,mak-guksu,fideuà,passatelli,kopytka,gnocchi di patate
wonton steamed|dumpling : har gow,har gau,ha gao,hargow,fun guo,bánh bột lọc,suanla chaoshou,kroppkaka,knedle,quenelle
dumpling : dampfnudel,germknödel
egg roll with shrimp|egg roll : chả giò,cha gio,nem rán,lumpia,lumpiang shanghai,fried spring roll
rice paper not fried : gỏi cuốn,goi cuon,summer roll,summer rolls,vietnamese spring rolls,fresh spring roll,popiah
scrambled egg|fried egg : gyeran-jjim,gyeran jjim,chawanmushi,khai yat sai,hangtown fry,zarangollo,oeufs en meurette,tamagoyaki
fried egg : yam khai dao
tofu|fried tofu : yong tau foo,sundubu-jjigae,soondubu jjigae,sundubu jjigae,agedashi tofu
garden salad : gado-gado,gado gado,yusheng,ketoprak,ulam,urap,kuluban
potato scalloped|potato au gratin homemade : gratin dauphinois,tartiflette,janssons frestelse
potato salad : salată de boeuf,vinegret,olivier salad
potato mashed : brændende kærlighed,trinxat
cornmeal|grits : tuwo masara,tuo zaafi,žganci,mealie pap,mealie meal,banku,nsima pap,sadza,phutu,funge de milho
pita|roti : kisra,kitcha,obi non,bolani,shaobing,laobing,qutab,dhebra,talo,fit-fit,pane carasau,manoushe,lavash
paratha|crepe : cong you bing,cong youbing,scallion pancake,green onion pancake
white bread|whole wheat bread : kalach,ka'ak,kaak,schiacciata,fouée,crescentina modenese,pampushka,himbasha,ambasha,pogača,blaa,korovai,mantou,yin si juan,farl,parker house roll,zopf,pane di altamura,bolo do caco,broa,pan de muerto,folar,rosca de reyes
cheese bread|cheese pastry : gougère,frico,flaouna,casatiello,kaassoufflé
crepe|pancake : bánh xèo,banh xeo,chataamari,chatamari,borlengo,racuchy,hotteok,qatayef,atayef,imagawayaki,taiyaki,bungeo-ppang,syrniki
fried bread|doughnut : gnocco fritto,cartellate,boortsog,calas,struffoli,diples,balushahi,tulumba,uštipci,kroštule,sgabeo,gosh-e fil,schuxen,ustipci
corn fritter : hushpuppy,hush puppies
pastry|cheese pastry : erbazzone,kolokythopita,pirozhki,pirog,karelian pasty,zelnik,plăcintă,vatrushka,flaounes,bridie,kibinai
pastry : spongata,mattentaart,tortell,bundevara,ma'amoul,maamoul,makroudh,gujia,mille-feuille,millefeuille,pastel de nata,pastéis de nata,kouign-amann,khaja,tompouce,pastiera,sfogliatella,nut roll,makowiec,mazurek,međimurska gibanica,shekerbura,cornulețe
croissant : pain au chocolat,chocolatine,kifli
sweet bun : chelsea bun,bath bun,london bun,zeeuwse bolus
cream puff custard : profiterole,profiteroles,croquembouche,éclair
bread pudding : capirotada,žemlovka
rice pudding : kabuni,rijstevlaai,payesh
tapioca pudding : sago pudding,sabudana kheer
custard : khira sagara,assidat zgougou,frangollo,leche flan
cheesecake : ostkaka,quarkkäulchen,chhena poda
sponge cake : karydopita,bibikkan,vasilopita,sfouf,madeleine,madeleines,clafoutis,spettekaka,rum baba,šakotis,tarta de santiago,bolo de mel,zwetschgenkuchen,baumkuchen,yule log,bienenstich
chocolate cake|brownie : sachertorte,sacher torte,rigó jancsi,petit gâteau,amandine,ruske kape
brownie : blondie,blondies
sugar cookie|wafer : roccocò,couque de dinant,thekua,kūčiukai,coyotas,kokis,krumkake,mustacciuoli,panellets,finikia,magenbrot,melomakarono
baklava : azerbaijani pakhlava,pakhlava,baklawa
ice cream : knickerbocker glory,arctic roll
plain yogurt|plain greek yogurt : shrikhand,mishti doi,cacık,labneh,labne
peanut candy : chikki,peanut chikki
`;
  const regionalParts = `
cassava cooked : eba,garri,attiéké,atieke,attieke,kokonte,konkonte,kondowole,pitsi-pitsî,funge,amala lafun,pirão
cassava cooked|plantain cooked : fufu,foufou,foofoo,fufuo,akpu
plantain cooked|fried plantain : alloco,aloco,dodo ikire,jibarito,patacones,tostones,mofongo,kelewele
yam boiled : amala,iyan,pounded yam
taro cooked : daheen,dasheen,kulolo,imoni
rice : tuwo shinkafa,omo tuo,pakhala,ogok-bap,saleeg,khichu,kutsinta,bánh bèo,pootharekulu,enduri pitha,arisa pitha,pitha,anarsa
rice|fish baked : thieboudienne,thiéboudiène,ceebu jen,ceeb u jen,kedgeree,yassa poisson
rice|chicken : yassa,poulet yassa,saleeg chicken,cabidela
rice|pork roast : cơm tấm,com tam suon,bánh chưng,zongzi,banh tet
rice|fried egg : kerak telor,omuraisu
rice|fried egg|ground beef : loco moco
rice|ground beef : dolma,dolmades,gołąbki,golubtsi,sarma,sartu
rice|spinach fresh cooked : spanakorizo
rice|blackeyed peas : waakye rice,hoppin' john
rice|coconut milk : sapin-sapin,khanom chan,seri muka,kralan,kalu dodol,modak,kozhukkatta,kozhukattai
rice noodles cooked|beef steak : bún bò huế,bo bun
rice noodles cooked|coconut milk : ohn no khao swè,khauk swè thoke,laksa lemak
rice noodles cooked|shrimp : gỏi cuốn,goi cuon tom,bún riêu
cooked millet : ragi mudde,koozh,thiakry
barley cooked : bazin
bulgur cooked|ground beef : kibbeh,kibbe,kubbeh,kibe
lentils|stew beef : haleem,halim,khichra
lentils|cooked pasta : ash reshteh,aash reshteh
chickpeas|plain yogurt : fatteh,fattet hummus
chickpeas : cocido madrileño,cocido lebaniego,panelle fritters
blackeyed peas : ekuru,moin moin,moi moi,akara,acarajé,frejon
cooked fava beans : ful medames,foul medames,ful mudammas,shahan ful,maccu,baghali ghatogh
black beans : feijoada brasileira
peanuts salted : kuli-kuli,ndolé,maafe,mafé,mafe,kare-kare,kare kare,ketoprak,groundnut stew
peanut butter : gado gado,peanut stew,fluffernutter
eggplant cooked : zaalouk,baba ghanoush,baba ganoush,babaganoush,mutabbal,moutabal,caponata,makdous,ajapsandali,escalivada
eggplant cooked|ground beef : karnıyarık,tepsi baytinijan,moussaka,musaka
spinach fresh cooked : efo riro,saag aloo
corn cooked : elote,esquites,corunda,umngqusho,cachupa,canjica
tortilla|cheddar cheese : sincronizada,pastel azteca
potato boiled|cheddar cheese : raclette,truffade potato
potato boiled|pork sausage : papet vaudois
potato boiled|ground beef : mince and tatties,millionbøf,minchee
potato boiled|fish baked : cullen skink,brandade
potato boiled : skordalia,korokke,pyttipanna,gamja-tang,halušky
chicken|pita : musakhan,musakhkhan,msakhan
chicken|walnuts excluding : satsivi,fesenjān,fesenjoon,fesenjan
chicken|cooked pasta : khao soi gai
chicken : dak-galbi,dakgalbi,choila chicken,ayam woku
ground beef : larb beef,laab beef,keema pav,american goulash
beef steak|fried egg : bife a cavalo
beef steak|cooked pasta : beshbarmak,naryn
beef steak : sukiyaki,shabu-shabu,fuqi feipian,bò 7 món,seswaa
beef brisket : burnt ends
beef tripe simmered : tripes à la mode de caen,dobradinha,baodu,menudo,mala mogodu
pork ribs : bak kut teh,soki
pork roast : butajiru,jing jiang rou si,laulau,cuchifritos
lamb chop : lechazo,méchoui,jingisukan,pinnekjøtt
ham|pork sausage : budae jjigae,budae-jjigae
fish baked : machher jhol,huachinango a la veracruzana
fish fried : ikan goreng,pecel lele
shrimp : aguachile,balchão,shrimp étouffée,tom yum goong,tom yam kung
eel : unagi,paling in 't groen
octopus : takoyaki,san-nakji
roe baked : pollock roe,karasumi,tarama
egg|bread : gyeran-ppang,gyeran bbang
egg : stracciatella soup,fios de ovos,thong yip
egg|plain yogurt : çılbır
plain yogurt : kadhi,majjige huli,dovga,tarator
feta cheese : tirokafteri,dakos
goat cheese : ġbejna
paneer|condensed milk : ras malai,rasmalai,kalakand,sandesh,chhena gaja,chhena jhili,chhena jalebi
paneer|syrup : rasgulla,rosogolla,rasagulla,chomchom,cham cham,pantua
chickpea flour|ghee : mysore pak,mysore paak,soan papdi,boondi,besan ladoo
ghee|sugar : sukhdi,churma,panjiri,kansar
cashews|sugar : kaju katli,kaju barfi
sesame seeds : tilkut,halva,halvah,jian dui
almonds : turrón,calisson,marzipan,ajoblanco
walnuts excluding : churchkhela,gozinaki,bündner nusstorte
shredded coconut : cocada,cocada amarela,serundeng,kulolo,coconut burfi
condensed milk : halo-halo,halo halo,ais kacang,bingsu,shaved ice with condensed milk
milk|sugar : krówki,chongos zamoranos,boeber
fried bread|syrup : jalebi,jilebi,imarti,ghevar,balushahi
meringue : eton mess,pavlova
marshmallow|dark chocolate : s'more,s'mores,smores
apple : brown betty,æbleflæsk,tufahije
`;
  function norm(q) {
    return String(q||'').slice(0,180).normalize('NFD').toLowerCase()
      .replace(/[\u0300-\u036f'’]/g,'').replace(/ø/g,'o').replace(/ł/g,'l')
      .replace(/đ/g,'d').replace(/ı/g,'i').replace(/æ/g,'ae').replace(/ß/g,'ss')
      .replace(/[^a-z0-9]+/g,' ').trim();
  }
  const groups=new Map(), spell=new Set(), cache=new Map();
  function register(block,part,allowSpelling=false) {
    for(const line of block.trim().split('\n')) {
      const [foods,aliases]=line.split(' : ');
      for(const word of aliases.split(',')){
        const key=norm(word);
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push({part,foods:foods.split('|')});
        if(allowSpelling && key.length>=5 && !key.includes(' '))spell.add(key);
      }
    }
  }
  register(terms,false,true);
  register(parts,true);
  register(regionalRecipes,false);
  register(regionalParts,true);
  // At most one insertion, deletion, substitution or adjacent key swap.
  // Limit spelling suggestions to selected food names, never arbitrary catalog tokens.
  function oneEdit(a,b) {
    if(Math.abs(a.length-b.length)>1||a[0]!==b[0])return false;
    if(b.length>a.length)return oneEdit(b,a);
    let i=0;
    while(i<b.length&&a[i]===b[i])i++;
    if(a.length!==b.length)return a.slice(i+1)===b.slice(i);
    return a.slice(i+1)===b.slice(i+1)||
      (a[i]===b[i+1]&&b[i]===a[i+1]&&a.slice(i+2)===b.slice(i+2));
  }
  function spelling(word) {
    if(word.length<5||word.length>20||/^(pitha|macaron|paska|kabuni|manju|fried|grill|steam|baked|south|sauce|fresh|plain|roast|spicy|stuffed|sweet|sugar|water|fruit|dried)$/.test(word))return '';
    let possible='';
    for(const candidate of spell){
      if(oneEdit(word,candidate)){
        if(possible)return ''; // No guess between conflicting corrections.
        possible=candidate;
      }
    }
    return possible;
  }
  const filler=new Set(('grilled homemade restaurant special fresh traditional authentic' +
    ' style classic spicy delicious extra with without a the and of mixed bowl plate' +
    ' portion serving prepared large small medium chopped cooked sliced sauce topped' +
    ' takeout takeaway combo platter meal photo unknown food dish cup g gram grams oz').split(' '));
  const unsafe=/\b(raw|uncooked|dehydrated|dry mix|unprepared|infant|baby food|seasoning|powdered drink)\b/i;
  const animal=/\b(chicken|beef|pork|turkey|lamb|goat|ham|bacon|salmon|fish|shrimp|tuna|meat|sausage|steak|pepperoni|seafood|salami|tripe|herring|eel|octopus|roe|brisket|meatballs|cod|clam|broth)\b/;
  function search(query,limit=8) {
    const foods=window.Foods;
    const out=[], seen=new Set();
    limit=Math.min(20,Math.floor(Number(limit)||0));
    if(!foods||limit<1||/^\s*\/(?:m|g)\//i.test(query))return out;
    const q=norm(query);
    if(!q||!/[a-z]/.test(q)||q==='background')return out;
    const words=q.split(' ').filter(w=>!/^\d+$/.test(w)).slice(0,20);
    const noMeat=/\b(veggie|veg|vegetarian|vegan|meatless)\b/.test(q);
    let attempts=0;
    function add(s,note,part){
      if(out.length>=limit||attempts>=16)return;
      if(!cache.has(s)){
        attempts++;
        if(cache.size>320)cache.clear();
        cache.set(s,foods.resolve(s));
      }
      const f=cache.get(s);
      if(!f||f.restaurant||(unsafe.test(f.name)&&!['raw mango','spinach'].includes(s))||seen.has(f.name)||!(f.grams>0)||!Number.isFinite(f.kcal))return;
      const name=norm(f.name);
      if(noMeat&&animal.test(name)&&!name.includes('no meat'))return;
      if(/\bvegan\b/.test(q)&&/\b(milk|cheese|cream|butter|egg|eggs|yogurt|paneer)\b/.test(name))return;
      seen.add(f.name);
      out.push({...f,estimated:true,matchNote:part?'Ingredient only · check portion':note});
    }
    function group(key,note){
      for(const choice of groups.get(key)||[]){
        for(const food of choice.foods)add(food,note,choice.part);
      }
    }
    const cleanWords=words.filter(w=>w.length>=2&&!filler.has(w));
    if(!cleanWords.length)return out;
    const simpler=cleanWords.join(' ');
    if(groups.has(q))group(q,'Related dish · check recipe');
    else if(groups.has(simpler))group(simpler,'Related dish · check recipe');
    else {
      const fixed=cleanWords.map(w=>groups.has(w)?w:spelling(w)||w);
      const corrected=fixed.join(' ');
      const note=corrected!==simpler?'Possible spelling · check match':'Related dish · check recipe';
      if(groups.has(corrected))group(corrected,note);
      else if(fixed.length>=2||corrected!==q)add(corrected,note,false);
      // Prefer multi-word matches before falling back to the possible ingredients.
      for(let size=Math.min(5,fixed.length);size>=2 && out.length<limit;size--){
        for(let i=0;i+size<=fixed.length;i++){
          const key=fixed.slice(i,i+size).join(' ');
          if(groups.has(key))group(key,note);
        }
        if(out.length)break;
      }
      if(!out.length) {
        const match=fixed.filter(w=>groups.has(w));
        for(const key of match) {
          const entries=groups.get(key);
          if(match.length===1)group(key,note);
          else add(entries[0].foods[0],note,true);
        }
      }
    }
    if(!out.length && cleanWords.length>1){
      for(const w of cleanWords){
        if(w.length>=4 && !/^(sauce|seasoned|style|fried|baked|roast|steamed|glazed|brown|green|organic|golden|black|white|stuffed|sweet|savory|fried|crispy|creamy|grain|different|plain|pasta|original|flavor|flavour|light|dark|crust|whole|frozen|soft|thick|thin|rich|fiber|fried|fresh|dried|full|american|french|indian|mexican|italian|chinese|japanese|thai|pork|meat|fish|turkish|food)$/.test(w)){
          // Only retain a standalone component when the actual name contains it.
          let n=out.length;add(w,'',true);
          if(out.length>n&&!norm(out[n].name).split(' ').includes(w)){seen.delete(out[n].name);out.pop();}
        }
      }
    }
    return out;
  }
  window.Broad={search};
})();
