const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const paths={
 play:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M10 8l6 4-6 4z',
 map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17',
 tee:'M19 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0M9 9l.2.2m2 2.5.2.2M7 17h10m-8 0 3 5 3-5',
 card:'M2 4h20v16H2zM2 9h20M2 14.5h20M9 9v11m6-11v11',
 person:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 6 0 0 1 16 0v2',
 pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 prev:'m14.5 6-6 6 6 6',next:'m9.5 6 6 6-6 6',down:'m6 9 6 6 6-6',
 filter:'M3 6h6m4 0h8M3 17h10m4 0h4M13 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 book:'M12 6Q7 3 2 5v15q5-2 10 0 5-2 10 0V5q-5-2-10 1v14',
 cross:'M6 6l12 12M6 18 18 6',expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
 flag:'M5 22V2l15 5-15 5M2 22h7',
 aim:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 1v5m0 12v5M1 12h5m12 0h5M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 clubs:'M3 3l15 16q3 3 4 0t-4-1M21 3 6 19q-3 3-4 0t4-1M2.5 2.5 7 7m14.5-4.5L17 7M13 19a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 pen:'M2 22 15 9m-9 9V12l9-9a4 4 0 0 1 6 6l-3 3h-4l2 2-4 4z',
 print:'M6 8V3h12v5M6 17H2V8h20v9h-4M6 14h12v7H6zm12-3h1',
 check:'m4 12 5 5L20 6',hill:'M1 19 9 5l5 8 3-5 6 11zM6 11l3 1 2-2',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.4'
};
const icon=(id,size=19)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[id]+'"/></svg>';
all('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon));
const names=['You','Partner'],sex=["Men’s","Women’s"],num=v=>v.toLocaleString('en-US'),range=Array.from({length:18},(_,i)=>i);
const fmt=v=>v<0?'+'+Math.abs(v):String(v);
const idx=p=>p.index<0?'+'+(-p.index).toFixed(1):p.index.toFixed(1);
const dot=t=>'<span class="dot" style="background:'+color[t]+'"></span>';
const opt=(s,v,l)=>'<option value="'+v+'" '+(s===v?'selected':'')+'>'+l+'</option>';
const select=(id,opts,pre='',label='',extra='')=>'<div class="select '+extra+'">'+pre+'<select aria-label="'+label+'" data-field="'+id+'">'+opts+'</select>'+icon('down',17)+'</div>';
const button=(id,body,css='',attrs='')=>'<button class="'+css+'" data-act="'+id+'" '+attrs+'>'+body+'</button>';
const avail=p=>tees.map((_,i)=>i).filter(t=>rating[p.g][t]);
const target=p=>Math.round(p.carry*(27.5-.09*Math.max(0,p.index-8)));
const best=p=>avail(p).reduce((a,t)=>Math.abs(lengths[t]-target(p))<=Math.abs(lengths[a]-target(p))?t:a);
const course=(p,t=p.t)=>{let a=rating[p.g][t];return a?Math.round((Math.round(p.index*10)*a[1]+Math.round(a[0]*10-10*(72+p.g))*113)/1130):null};
const club=(p,d)=>{
 if(d<=0)return 'On target';
 if(d<=p.carry*.30)return 'Pitch';
 const bag=[['SW',.385],['GW',.447],['PW',.502],['9-iron',.555],['8-iron',.61],['7-iron',.66],['6-iron',.71],['5-iron',.755],['Hybrid',.805],['5-wood',.85],['3-wood',.90]];
 return bag.find(([_,f])=>d<=p.carry*f)?.[0]||'Lay up';
};
function plan(p,h,t=p.t){
 let distance=yard[t][h],one=par[p.g][h]===3,fly=Math.min(distance,p.carry),left=distance-fly,plays=Math.round((one?distance:left)+holes[h][4]*.05*p.carry);
 let choice=one&&plays>.90*p.carry?(plays<=p.carry?'Driver':'Short in one'):left===0&&!one?'In range':club(p,plays);
 return {one,fly,left,choice,distance,plays}
}
const defaults=[{carry:230,index:12,g:0,t:1,auto:true},{carry:170,index:22,g:1,t:6,auto:true}];
let state={players:structuredClone(defaults),pair:false,active:0,h:0,safe:false};
try{let saved=JSON.parse(localStorage.getItem('springdale-v1'));if(saved?.players?.length===2)state=saved}catch{}
let filter=0,view;
function shotPlan(p,h){return state.caddie?bookPlan(p,h):plan(p,h)}
const player=()=>state.players[state.active],group=()=>state.players.slice(0,state.pair?2:1);
function save(){try{localStorage.setItem('springdale-v1',JSON.stringify(state))}catch{}}
const filters=['All holes','Front nine','Back nine','Scoring holes','Survival stretch','Par 3s','Par 4s','Par 5s'];
function subset(){let p=player();return range.filter(h=>[true,h<9,h>=9,[4,8,17].includes(h),si[p.g][h]<=4,par[p.g][h]===3,par[p.g][h]===4,par[p.g][h]===5][filter])}
function meta(){
 let p=player();
 $('#meta').innerHTML=['18 Holes','Par '+(72+p.g),num(lengths[p.t])+' Yards'].map(x=>'<span>'+x+'</span>').join('');
}
function render(){
 view=location.hash==='#fit'?'fit':location.hash==='#card'?'card':'atlas';
 all('nav a').forEach(a=>a.dataset.page===view?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 $('#title').textContent={atlas:'Course Atlas',card:'Scorecard',fit:'Tee Fit'}[view];meta();
 if(!subset().includes(state.h))state.h=subset()[0];
 $('#main').innerHTML=view==='atlas'?atlas():view==='fit'?fit():card();
 save()
}
function teeSelect(p,i=state.active){
 return select('tee'+i,avail(p).map(t=>opt(p.t,t,tees[t]+' tees  ·  '+num(lengths[t])+' yd')).join(''),dot(p.t),'Playing tee for '+names[i],'tee');
}
function carry(p,i=state.active){
 return '<label class="carry"><span>Driver carry <output id="carry'+i+'">'+p.carry+' yd</output></span><input type="range" min="80" max="350" step="1" data-field="carry'+i+'" value="'+p.carry+'" style="--fill:'+((p.carry-80)/2.7)+'%" aria-label="Driver carry in yards for '+names[i]+'"></label>'
}
function switcher(){
 return state.pair?'<div class="tabs">'+names.map((a,i)=>button('player'+i,a,state.active===i?'on':'','aria-pressed="'+(state.active===i)+'"')).join('')+'</div>':''
}
function toggle(act,on,str){return button(act,'<span class="switch"></span>'+str,'toggle','role="switch" aria-checked="'+on+'"')}
function atlas(){
 let h=state.h,p=player(),sel=subset();
 return '<div class="navigator">'+select('filter',filters.map((l,j)=>opt(filter,j,l)).join(''),icon('filter'),'Filter holes','filter')+
 '<div class="numbers '+(filter?'few':'')+'">'+sel.map(i=>button('hole'+i,i+1,i===h?'current':'','aria-label="Hole '+(i+1)+', par '+par[p.g][i]+', stroke index '+si[p.g][i]+'" aria-pressed="'+(i===h)+'"')).join('')+'</div></div>'+
 (filter===3||filter===4?'<p class="filtertext">'+(filter===3?'Par 5s with a chance to reach in two, depending on your drive.':'The four lowest stroke indexes for your selected rating.')+'</p>':'')+
 '<div class="grid"><section class="plate panel"><div class="platehead"><h2>Hole '+(h+1)+'</h2><div class="stats"><span>Par '+par[p.g][h]+'</span><span>'+yard[p.t][h]+' yds</span><span>Hcp '+si[p.g][h]+'</span></div><div class="arrows">'+button('prev',icon('prev'),'circle','aria-label="Previous hole"')+button('next',icon('next'),'circle','aria-label="Next hole"')+'</div></div>'+
 '<div class="maparea" id="art">'+plate()+'</div><div class="platefoot">'+toggle('safe',state.safe,'Safe miss & trouble')+'<small><span class="desktopOnly">Strategy illustration · </span>Not to scale</small>'+button('expand',icon('expand'),'expand','aria-label="Expand illustration"')+'</div></section>'+
 '<aside class="panel round"><div class="row"><h2>'+icon('clubs',26)+'Your game</h2>'+button('profile','Edit profile','link')+'</div>'+switcher()+
 '<label class="field">Playing tee'+teeSelect(p)+'</label>'+carry(p)+'<div id="approach" aria-live="polite">'+approach()+'</div></aside>'+
 '<section class="panel notes"><div><h2>'+icon('pen',23)+'Caddie notes</h2><p>'+holes[h][6]+'</p><div class="noteActions"><a href="'+flyovers[h]+'" target="_blank" rel="noopener" class="link">'+icon('play',17)+'Watch flyover</a>'+button('book',icon('book',17)+'Yardage book','link')+'</div></div><div class="terrain">'+icon('hill',26)+'<div>'+holes[h][5]+'</div>'+profileGraph(h)+'</div></section>'+
 '<aside class="panel fitlink" id="teerec">'+rec(p)+'</aside></div>'+routing()
}
function rec(p){
 return '<div class="row"><h3>Recommended tee</h3><a href="#fit">Tee Fit</a></div><div class="recommend">'+dot(best(p))+tees[best(p)]+' <small>'+num(lengths[best(p)])+' yd</small></div>'+(best(p)===p.t?'<p class="sub">You’re playing your suggested tees.</p>':button('apply','Use '+tees[best(p)]+' tees','link'))
}
function approach(){
 let p=player(),q=shotPlan(p,state.h),a=q.one?'Tee shot':q.left===0?'Green in range':q.choice==='Lay up'?'Second shot':'Approach shot';
 let alt=bookPlan(p,state.h);
 let extra=(!alt.one&&alt.start!=='Driver')?'<div class="caddietoggle">'+toggle('caddie',!!state.caddie,'Play '+alt.start+' off the tee')+'</div>':'';
 return '<div class="caption">'+icon('aim',18)+a+'</div><div class="shot"><strong>'+(q.one?q.distance:q.left)+' <span>yd</span></strong><b>'+q.choice+'</b></div>'+
 (holes[state.h][4]&&(q.left||q.one)?'<small>Plays like ~'+q.plays+' yd with slope</small>':q.choice==='Lay up'?'<small>Beyond estimated 3-wood range</small>':'')+extra
}
function profileGraph(h){
 let up=holes[h][4],u=up?up>0?[42,38,39,33,28,25,10,8]:[11,9,16,20,33,39,42,42]:[32,29,24,27,28,23,26,21];
 if(h===8)u=[21,16,17,22,32,41,32,25];
 if(h===13)u=[18,13,8,9,20,30,39,43];
 let d='M'+u.map((y,i)=>i*24+' '+y).join(' L');
 return '<svg viewBox="0 0 168 52" role="img" aria-label="Illustrative terrain profile, not measured"><path d="'+d+'V52H0Z" fill="#dce3ce"/><path d="'+d+'" fill="none" stroke="#57765c" stroke-width="2"/></svg><small>Illustrative terrain</small>'
}
function plate(){
 const h=state.h,p=player(),t=p.t,q=shotPlan(p,h),x=teeX(h,t),y=teeY(h,x),gx=890,gy=mid(h,gx),lx=x+q.fly*790/yard[0][h],ly=mid(h,lx);
 const [ax,ay,bx,by]=holes[h][3];
 let line=(a,b,c,d,second)=>'<path d="M'+a+' '+b+' Q'+(a+c)/2+' '+((b+d)/2-(second?12:24))+' '+c+' '+d+'" stroke="#fffdec" opacity=".9" stroke-width="5" fill="none"/><path d="M'+a+' '+b+' Q'+(a+c)/2+' '+((b+d)/2-(second?12:24))+' '+c+' '+d+'" stroke="'+(second?'#764622':'#103f33')+'" stroke-width="3" stroke-dasharray="'+(second?'6 7':'12 7')+'" fill="none"/>';
 const tag=(x,y,v,cl='')=>'<span class="tag '+cl+'" style="left:'+x/10+'%;top:'+y/4+'%">'+v+'</span>';
 const spot=(x,y,safe)=>'<ellipse cx="'+x+'" cy="'+(mid(h,x)+y)+'" rx="47" ry="32" fill="'+(safe?'#178659':'#c45231')+'" fill-opacity=".48" stroke="'+(safe?'#064e31':'#982118')+'" stroke-width="3" stroke-dasharray="6 3"/>';
 let labelY=Math.max(48,ly-58),sx=Math.min(855,Math.max(143,lx));
 return '<img class="drawing" src="h'+h+'.jpg" alt="Hole '+(h+1)+' strategy illustration. '+holes[h][5]+'. '+tees[box(t,h)]+' marker, '+q.fly+' yards to target landing, '+q.left+' yards remaining.">'+
 '<svg class="flight" viewBox="0 0 1000 400" aria-hidden="true">'+
 (state.safe?spot(ax,ay,true)+spot(bx,by,false):'')+
 line(x,y,lx,ly,false)+(q.left?line(lx,ly,gx,gy,true):'')+
 '<circle cx="'+x+'" cy="'+y+'" r="10" fill="'+color[box(t,h)]+'" stroke="#1c3f32" stroke-width="3"/>'+
 (q.left?'<circle cx="'+lx+'" cy="'+ly+'" r="21" fill="#fff" fill-opacity=".35" stroke="#fff" stroke-width="2"/><circle cx="'+lx+'" cy="'+ly+'" r="10" fill="#194b39" stroke="white" stroke-width="4"/>':'')+
 '<g transform="translate(890 '+gy+')"><g class="pinFlag"><ellipse rx="8" ry="3.6" fill="#183221"/><path d="M0 0V-69" stroke="white" stroke-width="5"/><path d="M0 0V-69" stroke="#28372d" stroke-width="2.5"/><path d="M1 -70 Q15 -78 37 -60 Q23 -62 1 -48Z" fill="#b53624" stroke="#8f2518"/></g></g></svg>'+
 (!state.safe?tag(sx-(q.left?0:98),labelY,(q.one?q.choice:q.fly+' yd'), 'primary')+
 (q.left>0?tag(Math.min(856,(lx+gx)/2),Math.min(351,(ly+gy)/2+51),q.left+' yd','secondary'):''):
 tag(Math.min(867,ax),Math.max(48,mid(h,ax)+ay-64),'Safe miss','primary')+tag(Math.min(795,bx),Math.min(353,Math.max(mid(h,ax)+ay+25,mid(h,bx)+by+64)),holes[h][7],'risk'))+
 ((t===2||t===5)?'<small class="physical">'+dot(box(t,h))+tees[box(t,h)]+' marker</small>':'')
}
function profileBlock(p,i){
 return '<div class="person"><div class="row"><h3>'+names[i]+'</h3><b id="choice'+i+'">'+dot(best(p))+tees[best(p)]+' recommended</b></div>'+carry(p,i)+
 '<div class="pairfields"><label class="field">Handicap Index<input aria-label="'+names[i]+' Handicap Index" type="number" step=".1" min="-10" max="54" data-field="index'+i+'" value="'+p.index.toFixed(1)+'"></label><label class="field">Rating'+select('rating'+i,sex.map((a,j)=>opt(p.g,j,a)).join(''),'','Rating for '+names[i])+'</label></div><label class="field">Playing tee'+teeSelect(p,i)+'</label><div class="row auto">'+toggle('auto'+i,p.auto,'Follow recommendation')+'<small id="ch'+i+'">Course Hcp '+fmt(course(p))+'</small></div></div>'
}
function profiles(){return '<div class="row compare">'+toggle('pair',state.pair,'Compare with a partner')+'</div>'+group().map(profileBlock).join('')+'<small class="muted">Enter a plus index as a negative number. Settings save on this device.</small>'}
function fit(){
 return '<div class="grid fit"><section class="panel padded"><h2>'+icon('person',24)+'Your game</h2>'+profiles()+'</section><div class="fitresults" id="results">'+results()+'</div></div>'
}
function results(){
 let p=player(),t=best(p);
 return '<section class="panel padded"><div class="row"><h2>Best tee fit</h2>'+switcher()+'</div><div class="best"><div>'+dot(t)+tees[t]+' tees</div>'+num(lengths[t])+' yd · Course Hcp '+fmt(course(p,t))+'</div><p>At '+p.carry+' yards of carry and a '+idx(p)+' index, your target length is about '+num(target(p))+' yards. '+tees[t]+' is the closest rated set.'+(t===6&&target(p)<4300?' Consider shorter starts if approaches still feel long.':'')+'</p>'+
 '<div class="actions">'+(p.t!==t?button('apply','Use '+tees[t]+' tees','solid'):'')+'<a class="outline" href="#atlas">Explore '+tees[p.t]+' tees</a></div></section>'+
 '<section class="panel padded"><div class="row"><h2>Course handicaps</h2>'+button('about',icon('info'),'circle','aria-label="How this works"')+'</div><div class="tablebox"><table><thead><tr><th>Tee</th><th>Yards</th><th>Rating</th><th>Slope</th>'+group().map((p,i)=>'<th>'+names[i]+'</th>').join('')+'</tr></thead><tbody>'+
 tees.map((a,t)=>{let r=rating[p.g][t];return '<tr class="'+(t===p.t?'chosen':'')+'"><td>'+(r?button('choose'+t,dot(t)+a+(p.t===t?icon('check',15):''),'teeLink'):dot(t)+a)+'</td><td>'+num(lengths[t])+'</td><td>'+(r?r[0].toFixed(1):'—')+'</td><td>'+(r?r[1]:'—')+'</td>'+group().map(q=>'<td>'+ (rating[q.g][t]?fmt(course(q,t)):'—')+'</td>').join('')+'</tr>'}).join('')+'</tbody></table></div><small>'+sex[p.g]+' rating and slope shown. Select a rated tee to play it. A dash means no published rating.</small></section>'+
 '<section class="panel padded"><h2>Second-shot reality check</h2><p>Estimated clubs after a '+p.carry+'-yard drive on each par 4. Compare '+tees[p.t]+' with another set.</p>'+compareTable()+'</section>'
}
let versus=null;
function compareTable(){
 let p=player(),a=p.t,b=versus!==null&&versus!==a?versus:a===best(p)?(a===6?5:a+1):best(p);
 return '<div id="matrix"><div class="row vs"><b>'+dot(a)+tees[a]+'</b> vs. '+select('versus',tees.map((c,i)=>i!==a?opt(b,i,c):'').join(''),dot(b),'Compare approaches against')+'</div><table><thead><tr><th>Hole</th><th>'+tees[a]+'</th><th>'+tees[b]+'</th></tr></thead><tbody>'+range.filter(h=>par[p.g][h]===4).map(h=>'<tr><td>'+button('go'+h,h+1,'link')+'</td>'+[a,b].map(t=>{let q=plan(p,h,t);return '<td>'+q.left+' yd · '+q.choice+'</td>'}).join('')+'</tr>').join('')+'</tbody></table><small>Yards remaining exclude roll. Clubs reflect estimated slope. Select a hole to open the atlas.</small></div>'
}
let full=false;
function card(){
 return '<div class="cardtools row"><div class="tabs">'+button('personal',state.pair?'Paired card':'My card',full?'':'on')+button('full','All tees',full?'on':'')+'</div><div class="actions">'+button('profile',state.pair?'Edit players':'Add partner','outline')+button('book',icon('book',18)+'Yardage book','solid')+button('print',icon('print',18)+'Print card','outline')+'</div></div>'+
 '<div class="printhead">Springdale Golf · Canton, NC <span>Date __________________</span></div>'+
 (!full?'<div class="playercards">'+group().map((p,i)=>'<div class="panel cardprofile"><h3>'+names[i]+'</h3>'+teeSelect(p,i)+'<small>'+sex[p.g]+' · Index '+idx(p)+' · Course Hcp '+fmt(course(p))+'</small></div>').join('')+'</div>':'')+
 '<div class="panel cardpanel"><div class="tablebox"><table class="score '+(full?'full':'')+'">'+(full?fullcard():paired())+'</table></div></div>'+
 '<div class="cardhint">'+(full?'Hybrid uses White and Gold. Hybrid 2 uses Red and Green. Ratings are shown as course rating / slope.':'SI = stroke index. Mark gross scores in the blank columns. <span class="screenOnly">Select any hole to open its diagram.</span>')+'</div>'+
 ((full||group().some(p=>p.t===2))?'<p class="cardhint">Hybrid totals on the resort card are 2,879 out and 3,124 in (6,003). Its marked holes sum to 2,936 out and 3,054 in (5,990). Totals here follow the printed card.</p>':'')
}
const cell=(s,tag='td',attr='')=>'<'+tag+' '+attr+'>'+s+'</'+tag+'>';
const sum=(a,h)=>h==='Total'?a.reduce((v,w)=>v+w):a.slice(h==='Out'?0:9,h==='Out'?9:18).reduce((v,w)=>v+w);
const rows=[...range.slice(0,9),'Out',...range.slice(9),'In','Total'];
const val=(a,h)=>typeof h==='string'?sum(a,h):a[h];
function dist(t,h){return t===2&&typeof h==='string'?{Out:2879,In:3124,Total:6003}[h]:val(yard[t],h)}
function paired(){
 return '<thead><tr><th></th>'+group().map((p,i)=>cell(names[i]+' · '+tees[p.t]+' tees','th','colspan="4"')).join('')+'</tr><tr><th>Hole</th>'+group().map(()=>'<th>Yds</th><th>Par</th><th>SI</th><th>Score</th>').join('')+'</tr></thead><tbody>'+
 rows.map(h=>{let tot=typeof h==='string';return '<tr class="'+(tot?'total':'')+'">'+cell(tot?h:button('go'+h,h+1,'link'))+group().map(p=>cell(dist(p.t,h))+cell(val(par[p.g],h))+cell(tot?'':si[p.g][h])+cell('','td','class="blank"')).join('')+'</tr>'}).join('')+'</tbody>'
}
function fullcard(){
 return '<thead><tr><th>Hole</th>'+tees.map((a,i)=>cell(dot(i)+a,'th')).join('')+'<th>Par M</th><th>SI M</th><th>Par W</th><th>SI W</th></tr></thead><tbody>'+rows.map(h=>{let tot=typeof h==='string';return '<tr class="'+(tot?'total':'')+'">'+cell(tot?h:button('go'+h,h+1,'link'))+tees.map((a,t)=>cell(dist(t,h))).join('')+[0,1].map(g=>cell(val(par[g],h))+cell(tot?'':si[g][h])).join('')+'</tr>'}).join('')+
 rating.map((a,i)=>'<tr class="rates">'+cell(sex[i])+a.map(v=>cell(v?v[0].toFixed(1)+' / '+v[1]:'—')).join('')+cell('Rating / slope','td','colspan="4"')+'</tr>').join('')+'</tbody>'
}
function about(){return '<article><h3>From farm to fairway</h3><p>Fred Tingle bought Springdale Farm in 1968 and opened the first nine that year. The course grew to 18 in 1972. The climb at No. 13, the Springdale Spasm, gets the first stroke on both cards. It plays as a par 4 for men and a par 5 for women.</p><h3>Reading the atlas</h3><p>The plates are strategy sketches based on the resort’s hole notes and a visual review of all 18 drone clips. Each hole links to the original flyover. The No. 8 plate follows the downhill par 3 in the footage and hole entry, which differ from the signature-hole summary. Terrain, trees, sand, water, landing zones and angles are illustrative. Only the hole lengths come from the scorecard. Use course markers or cart GPS for actual carries. Red, white and blue pin positions indicate front, middle and back.</p><p>The dark line defaults to driver carry without roll, capped at the green. The yardage book uses shorter clubs on 4, 14 and drivable holes. Switch to the suggested tee club under the approach estimate to compare it with driver. For layups, choose a club that stops safely short of any crossing after checking the actual distance. The lighter leg shows the remaining distance, even when it takes more than one shot. On par 3s, we suggest a club for the whole hole. On shorter holes the full driver projection can run beyond the sensible layup.</p><h3>Tee fit & clubs</h3><p>Our planning estimate targets 27.5 times driver carry, reducing that multiplier by 0.09 for each index point over 8 to keep approaches manageable. The nearest rated set wins, with ties going to the shorter tee. This is a guide for pace and enjoyment, independent of the USGA handicap calculation.</p><p>Club estimates use carry ratios from 38.5% for a sand wedge to 66% for a 7-iron and 90% for a 3-wood. We allow 5% of driver carry per club of slope on marked climbs and drops. Adjust for your own bag and lie.</p><h3>Course Handicap</h3><p>Handicap Index × (Slope ÷ 113) + Course Rating − par, rounded to the nearest integer. A plus handicap is shown with a + sign. Unrated combinations have no calculated handicap.</p><h3>Scorecard notes</h3><p>The printed card takes precedence on two holes. Green on 3 is 73 yards on the card and 131 on the website. Gold on 13 is 335 on the card and 355 online. Confirm both markers on the day. Hybrid plays Gold on 2, 6, 8 and 13–16 and White elsewhere. Those holes sum to 5,990 yards, while the resort prints 6,003. We retain its published totals. Hybrid 2 plays Green on 1, 6, 7, 11, 13 and 16, with Red elsewhere.</p><h3>Sources</h3>'+
 [['Springdale Golf scorecard (PDF)','https://symphony.cdn.tambourine.com/springdale-golf/media/springdale_score-card-2025-689263186d32e.pdf'],['Springdale hole guide','https://www.springdalegolfnc.com/springdale-golf-course'],['USGA · Rule 6.1a','https://www.usga.org/handicapping/roh/Content/rules/6%201a%2018%20holes.htm'],['Golf Course Trades · Springdale history','https://golfcoursetrades.com/springdale-country-club-building-with-passion-for-area/amp/'],['Springdale · Course history and routing','https://formula18golf.com/courses/springdale-cc-canton-nc'],['Hybrid markers · GreenChip Golf','https://greenchipgolf.com/golf/nc/canton/springdale-resort']].map(([s,l])=>'<a href="'+l+'" rel="noopener" target="_blank">'+s+'</a>').join('')+'</article>'}
let modal=$('#modal');
modal.addEventListener('close',()=>{if(!modal.open)modal.replaceChildren()});
function openModal(kind){
 let z=kind==='expand',profile=kind==='profile';
 modal.className=z?'large':'';
 modal.dataset.kind=kind;
 modal.innerHTML='<div class="row mtop"><h2>'+(z?'Hole '+(state.h+1)+' · '+yard[player().t][state.h]+' yd':profile?'My game':kind==='book'?'Yardage book':'Course guide')+'</h2>'+button('close',icon('cross',23),'circle','aria-label="Close"')+'</div>'+
 (kind==='book'?bookDialog():z?'<div class="maparea">'+plate()+'</div><div class="platefoot">'+toggle('safe',state.safe,'Safe miss & trouble')+'<small>Not to scale</small></div>':profile?profiles()+'<div class="actions">'+button('close','Done','solid')+button('seeFit','View tee fit','outline')+'</div>':about());
 if(!modal.open)modal.showModal()
}
function refresh(){let kind=modal.open?modal.dataset.kind:'';render();if(kind)openModal(kind)}
function step(k){let a=subset();state.h=a[(a.indexOf(state.h)+k+a.length)%a.length];render()}
function sync(p,i){
 if(p.auto||!rating[p.g][p.t])p.t=best(p);
 save();meta();
 let root=modal.open?modal:$('#main');
 let ch=root.querySelector('#ch'+i);
 if(ch){
  ch.textContent='Course Hcp '+fmt(course(p));
  root.querySelector('#choice'+i).innerHTML=dot(best(p))+tees[best(p)]+' recommended';
  root.querySelector('[data-field="tee'+i+'"]').parentElement.outerHTML=teeSelect(p,i)
 }
 if(modal.open)return;
 if(view==='atlas'){
  $('.stats span:nth-child(2)').textContent=yard[p.t][state.h]+' yds';
  $('#art').innerHTML=plate();$('#approach').innerHTML=approach();$('#teerec').innerHTML=rec(p);$('.routing').outerHTML=routing();
  $('.round .tee').outerHTML=teeSelect(p,i)
 }else if(view==='fit')$('#results').innerHTML=results()
}
document.addEventListener('input',e=>{
 let el=e.target,f=el.dataset.field;if(!f)return;
 let i=+f.slice(-1),p=state.players[i];
 if(f.startsWith('carry')){
  p.carry=+el.value;el.style.setProperty('--fill',(p.carry-80)/2.7+'%');el.previousElementSibling.querySelector('output').textContent=p.carry+' yd';sync(p,i)
 }else if(f.startsWith('index')&&el.value!==''&&el.validity.valid){p.index=+el.value;sync(p,i)}
});
document.addEventListener('focusout',e=>{let el=e.target,f=el.dataset.field;if(f?.startsWith('index')&&el.value==='')el.value=state.players[+f.slice(-1)].index.toFixed(1)});
document.addEventListener('change',e=>{
 let el=e.target,f=el.dataset.field;if(!f||f.startsWith('carry'))return;
 if(f==='bookmode'){$('#bookstatus').replaceChildren();return;}
 let i=+f.slice(-1),p=state.players[i],v=+el.value;
 if(f==='filter'){filter=v;if(!subset().includes(state.h))state.h=subset()[0]}
 else if(f==='versus'){versus=v;$('#matrix').outerHTML=compareTable();return}
 else if(f.startsWith('tee')){p.t=v;p.auto=false}
 else if(f.startsWith('rating')){p.g=v;if(p.auto||!rating[v][p.t])p.t=best(p)}
 else if(f.startsWith('index')){p.index=el.value===''?p.index:Math.round(Math.min(54,Math.max(-10,v))*10)/10;el.value=p.index.toFixed(1);sync(p,i);return}
 refresh()
})
document.addEventListener('click',e=>{
 if(e.target===modal&&e.clientX>=0){let b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close()}
 let btn=e.target.closest('[data-act]');if(!btn)return;
 let a=btn.dataset.act,i=Number(a.match(/\d+/)?.[0]),p=player();
 if(['profile','expand','about','book'].includes(a))return openModal(a);
 if(a==='saveBook')return saveBook(btn);
 if(a==='close')return modal.close();
 if(a==='seeFit'){modal.close();location.hash='fit';return}
 if(a==='prev'||a==='next')return step(a==='next'?1:-1);
 if(a==='print')return window.print();
 if(a==='pair'){state.pair=!state.pair;if(!state.pair)state.active=0;full=false}
 else if(a==='safe')state.safe=!state.safe;
 else if(a==='caddie')state.caddie=!state.caddie;
 else if(a==='apply'){p.auto=true;p.t=best(p)}
 else if(a==='full'||a==='personal')full=a==='full';
 else if(a.startsWith('auto')){let q=state.players[i];q.auto=!q.auto;if(q.auto)q.t=best(q)}
 else if(a.startsWith('choose')){p.t=i;p.auto=false}
 else if(a.startsWith('player'))state.active=i;
 else if(a.startsWith('hole'))state.h=i;
 else if(a.startsWith('jump')){filter=0;state.h=i;refresh();$('.navigator').scrollIntoView({block:'start'});return}
 else if(a.startsWith('go')){state.h=i;filter=0;location.hash='atlas';return}
 refresh()
});
window.addEventListener('hashchange',()=>{if(modal.open)modal.close();render();window.scrollTo(0,0)});
document.addEventListener('keydown',e=>{
 if(view!=='atlas'||modal.open||e.target.matches('input,select')||e.metaKey||e.ctrlKey||e.altKey)return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}
});
render()

function routing(){
 let p=player();
 return '<section class="panel routing"><div class="row"><h2>Routing at a glance</h2><small>Bar height shows yardage · Brass marks stroke indexes 1–4</small></div><div class="ribbons">'+[0,1].map(n=>'<div class="ribbon"><h3>'+(n?'Back':'Front')+' nine · '+num(dist(p.t,n?'In':'Out'))+' yd</h3>'+range.slice(9*n,9*n+9).map(h=>button('jump'+h,'<small>'+yard[p.t][h]+'</small><span class="bar" style="--ht:'+Math.round(yard[p.t][h]*.13)+'px"></span><b>'+(h+1)+'</b>',(si[p.g][h]<=4?'tough ':'')+(state.h===h?'here':''),'aria-label="Go to hole '+(h+1)+', '+yard[p.t][h]+' yards, stroke index '+si[p.g][h]+'"')).join('')+'</div>').join('')+'</div></section>'
}
