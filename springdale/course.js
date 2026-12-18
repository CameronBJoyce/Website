// Springdale Golf, 2025 scorecard. Arrays are in playing order.
const tees=['Blue','White','Hybrid','Gold','Red','Hybrid 2','Green'];
const color=['#365b90','#fffef8','linear-gradient(115deg,#fff 50%,#d0a34b 50%)','#c89c43','#b1463a','linear-gradient(115deg,#b1463a 50%,#38715a 50%)','#38715a'];
const yard=[
[409,404,169,365,464,468,354,212,513,596,394,177,476,406,396,463,200,553],
[393,396,160,335,450,401,339,192,460,511,379,153,422,393,378,447,153,476],
[],
[336,304,150,290,436,344,324,151,448,461,361,123,335,323,305,419,132,420],
[328,296,140,230,417,336,309,133,430,410,348,108,330,312,299,374,112,414],
[],
[227,271,73,222,381,287,232,124,355,360,205,100,295,249,261,309,102,385]];
const box=(t,h)=>t===2?([2,6,8,13,14,15,16].includes(h+1)?3:1):t===5?([1,6,7,11,13,16].includes(h+1)?6:4):t;
for(let t of [2,5])yard[t]=yard[0].map((_,h)=>yard[box(t,h)][h]);
const lengths=[7019,6438,6003,5662,5326,4856,4438];
const rating=[[[73.8,135],[70.9,128],[68.9,125],[67.6,121],[66.1,118],[63.8,114],[62.3,112]],[null,null,null,[72.7,132],[71.3,125],[69,119],[65.7,117]]];
const par=[[4,4,3,4,5,4,4,3,5,5,4,3,4,4,4,4,3,5],[4,4,3,4,5,4,4,3,5,5,4,3,5,4,4,4,3,5]];
const si=[[6,4,18,14,12,2,8,16,10,9,11,17,1,7,5,3,15,13],[10,4,18,14,8,2,12,16,6,5,13,17,1,9,11,3,15,7]];
// Strategy plates, schematic centerlines and hazards in local drawing coordinates.
// y profile, bunker offsets, water, good target and trouble, estimated club adjustment.
const holes=[
[[273,228,185,145,123,128,155,201,240],[[480,-62,24],[841,-43,30]],null,[512,0,557,87],0,"Dogleg right","Play to the middle of the bend. The trees pinch in on the right, so resist the shortcut. From the fairway, check the carry over the front-left bunker.","Inside trees"],
[[201,198,196,195,191,187,182,181,180],[[826,49,32],[875,-50,23]],null,[879,0,828,49],0,"Deep green","Stay between the flanking bunkers. The right one starts short of the green. Check the flag before choosing an iron for this deep target.","Right bunker"],
[[242,226,224,214,191,172,159,151,148],[[860,60,37]],null,[906,-12,858,63],1,"Uphill","Take enough club for the climb and the ridge through the middle. The large bunker sits to the right. A ball that stalls on the slope can roll back toward you.","Right bunker"],
[[170,165,165,178,198,220,233,238,231],[[865,-52,22],[819,46,30]],"pond",[572,7,748,-51],0,"Water at the green","Water cuts in from the left and a bunker narrows the entry on the right. Consider a shorter tee club to leave a full shot over the pond.","Pond short-left"],
[[243,232,199,181,161,153,169,175,183],[[432,-54,30],[829,-41,34],[850,43,24]],null,[502,-13,552,54],0,"Reachable in two","Keep left of center without bringing the fairway bunker into play. The big tree on the right can block the second. If the line is clear, aim between the two greenside bunkers.","Blocking tree"],
[[125,158,192,224,244,236,199,157,124],[[881,-58,23]],"blind",[606,19,654,-70],1,"Uphill · blind water","The front nine’s hardest hole climbs past a pond hidden on the left. Favor the right half for your approach and allow for the climb to a wide green.","Blind pond"],
[[171,167,164,161,171,199,224,242,248],[[836,-49,31]],null,[881,12,836,-49],1.5,"Uphill","The bunker sits short and left. Give the climb another club or two and aim for the middle of the green.","Left bunker"],
[[251,241,221,195,170,162,160,163,160],[[952,-16,30],[961,48,22]],null,[860,0,952,0],-1,"Downhill","The tee looks down onto a green that runs away from you. Land it on the front half. Two bunkers wait beyond the putting surface.","Back bunkers"],
[[174,194,215,228,225,204,173,154,142],[[864,48,28]],666,[554,-6,666,0],0,"Downhill layup","A good drive gives you a chance in two. Otherwise leave a cushion before the creek, as the downslope feeds the ball toward it. Sand guards the right of the green.","Creek"],
[[247,217,170,134,133,170,210,221,193],[[829,-15,28]],558,[475,-7,558,0],1,"Uphill second","Plan for three shots. Check the creek carry before committing to the uphill second. Leave room to fly the bunker at the front of the green.","Creek"],
[[216,205,193,173,163,158,168,192,205],[],784,[532,-19,784,1],0,"Creek at the green","Start a little left of center. The stream crosses below the green, with the bridge off to the right. Choose a club that carries all the way onto the putting surface.","Front creek"],
[[174,176,177,189,202,217,222,225,229],[[844,47,25]],null,[881,-11,843,46],-1,"Downhill","Favor the center on this downhill shot. The bunker is short-right. Read the green from both sides before committing to a line.","Right bunker"],
[[263,223,179,132,109,119,158,207,246],[[483,47,29],[851,54,29]],"spasm",[465,-13,488,49],1,"Springdale Spasm","Drive left of the fairway bunker. Beyond the crossing, the approach climbs between the creek on the left and a bunker on the right. Farther right is out of bounds.","Inside bunker"],
[[117,154,200,245,264,250,207,159,122],[[839,-47,28],[842,50,24]],null,[460,4,525,-83],-2,"Downhill dogleg left","Find the crest with a hybrid or fairway wood. From there the fairway falls left between two bunkers. The descent can take two clubs off the approach.","Inside trees"],
[[218,213,210,208,206,201,198,193,190],[],null,[856,0,954,2],2,"Uphill","The way in is straight and open, but the climb can cost two extra clubs. Stay below the flag to putt uphill on the back-to-front slope.","Above the pin"],
[[248,219,188,164,149,156,175,194,213],[[510,49,32]],767,[494,-13,514,47],0,"Dogleg right","Drive just left of the fairway sand at the gentle right bend. Fly the creek to a deep green below the tower. Pin position can change your choice by three clubs.","Right bunker"],
[[244,230,210,186,170,157,153,154,160],[],791,[886,10,791,0],0,"Creek carry","Leave the trees to your left and take enough club to fly the stone-lined creek. The middle of the green gives you room on both sides.","Short miss"],
[[216,207,188,167,161,175,199,218,234],[[814,-45,29],[858,46,26]],648,[529,-5,648,8],0,"Creek crossing","The creek bends along the right and crosses the layup area. Check the carry before going for it in two. Aim between the bunkers and allow for subtle breaks.","Layup creek"]
];
function mid(h,x){let a=holes[h][0],u=Math.min(7.999,Math.max(0,(x-100)/98.75)),i=Math.floor(u);return a[i]+(a[i+1]-a[i])*(u-i)}
const teeX=(h,t)=>890-790*yard[t][h]/yard[0][h];
if(typeof module!=='undefined')module.exports={holes,mid,teeX,par,box,yard,si,rating,lengths};

const flyovers=["1-6617fc4d49f61","2_1-6617feab5f449","3_1-6617fec928fe5","4_1-6617ff35ed9c8","5_1-6618005313d67","6_1-6618008adfdee","7_1-6618010b12cc8","8_1-6618015fe4d5c","9_1-661801c63ec9a","10_1-661801c726402","11_1-661801c82070a","12_1-6618026b9748b","13_1-6618026c66f6a","14_1-6618026d638d2","15_1-6618026e45ecf","16_1-661803794bcaf","17_1-6618037a47997","hole-18_1-6618037af413f"].map(name=>"https://symphony.cdn.tambourine.com/springdale-golf/media/drone-"+name+".mp4");
function teeY(h,x){return mid(h,x)+(x>=(par[0][h]===3?625:228+(h%4)*11)?(-1)**h*66:0)}
