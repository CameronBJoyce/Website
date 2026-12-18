// Small, local PDF writer. Text remains searchable and all numbers use the live profile.
function bookPlan(p,h){
 const q=plan(p,h),carry=p.carry;
 if(q.one){
  return {...q,start:q.choice==='Short in one'?'Driver':q.choice,
   clubLine:q.choice==='Short in one'?'Beyond carry · plan two shots':q.plays===q.distance?'Target the middle':'Plays like '+q.plays+' yd',
   fly:Math.min(q.distance,Math.max(0,carry+q.distance-q.plays))};
 }
 let start='Driver',fly=q.fly;
 // Treat the two shorter-club recommendations as alternatives to a full drive.
 if(h===3||h===13||q.distance<=carry){
  const cap=h===13?.85:.805,limit=Math.min(cap*carry,q.distance*(h===3?.65:.70));
  const teeClub=[['5-wood',.85],['Hybrid',.805],['5-iron',.755],['6-iron',.71],['7-iron',.66],['8-iron',.61],['9-iron',.555],['PW',.502],['GW',.447],['SW',.385]].find(([,v])=>Math.round(v*carry)<=Math.ceil(limit));
  if(teeClub){start=teeClub[0];fly=Math.round(teeClub[1]*carry)}
 }
 const left=q.distance-fly,plays=Math.max(1,Math.round(left+holes[h][4]*.05*carry)),choice=club(p,plays);
 let clubLine=choice+' · '+left+' yd left';
 if(choice==='Lay up'){
  const next=left>carry*1.28?'3-wood':left>carry*1.08?'5-wood':'Hybrid';
  clubLine=next+' · lay up';
 }
 return {...q,start,fly,left,choice,plays,clubLine}
}
function bookDialog(){
 return '<div class="bookpanel"><p>One illustrated page per hole, with tee markers, estimated clubs, safe targets and caddie notes. Save it before you play for offline access.</p>'+
 group().map((p,i)=>'<div class="bookplayer"><div><b>'+names[i]+'</b> · '+dot(p.t)+tees[p.t]+' tees</div><small>'+sex[p.g]+' · '+p.carry+' yd carry · Course Hcp '+fmt(course(p))+'</small></div>').join('')+
 (state.pair?select('bookmode',opt(2,2,'Both golfers on each page')+opt(2,0,'Your book only')+opt(2,1,'Partner’s book only'),'','Golfers to include'):'')+
 '<small>Holes 4 and 14 use shorter tee clubs. Diagrams are schematic. Check hazard distances on the course.</small><div class="actions">'+button('saveBook',icon('book')+'Download PDF','solid')+button('profile','Edit players','outline')+'</div><div role="status" id="bookstatus"></div></div>'
}
async function saveBook(btn){
 const mode=Number($('#modal [data-field="bookmode"]')?.value||0),players=structuredClone(mode===2?group():[state.players[mode]]),status=$('#bookstatus');
 btn.disabled=true;status.textContent='Preparing 18 holes…';
 try{
  let imgs=[];
  for(let i=0;i<18;i+=6){
   const data=await Promise.all(range.slice(i,i+6).map(async h=>{
    const resp=await fetch('h'+h+'.jpg');if(!resp.ok)throw Error('Plate unavailable');
    const buf=new Uint8Array(await resp.arrayBuffer());
    if(buf[0]!==255||buf[1]!==216)throw Error('Invalid plate');
    return buf
   }));
   imgs.push(...data);status.textContent='Preparing '+imgs.length+' of 18 holes…'
  }
  if(!modal.open||!status.isConnected)return;
  const blob=makeBook(players,imgs,mode===1?1:0);
  const u=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=u;a.download='Springdale-'+(mode===2?'Paired':tees[players[0].t].replace(' ','-'))+'-Yardage-Book.pdf';
  status.textContent='Your PDF is ready. ';status.appendChild(a);a.textContent='Save again';a.className='link';a.click();
  const open=document.createElement('a');open.href=u;open.target='_blank';open.rel='noopener';open.className='link';open.textContent='Open PDF';status.append(' · ',open);
  modal.addEventListener('close',()=>setTimeout(()=>URL.revokeObjectURL(u),60000),{once:true})
 }catch(err){status.textContent='Could not load every illustration. Check your connection and try again.'}
 finally{btn.disabled=false}
}
function makeBook(players,images,first=0){
 const enc=new TextEncoder(),pdf=[],offset=[0],pages=[];
 let length=0;
 function put(a){const bytes=typeof a==='string'?enc.encode(a):a;pdf.push(bytes);length+=bytes.length}
 function object(id,content,data){
  offset[id]=length;put(id+' 0 obj\n'+content);
  if(data){put('\nstream\n');put(data);put('\nendstream')}
  put('\nendobj\n')
 }
 put('%PDF-1.4\n%Springdale\n');
 object(1,'<< /Type /Catalog /Pages 2 0 R /PageLayout /SinglePage >>');
 pdfFonts.forEach((font,i)=>{
  const data=Uint8Array.from(atob(font.b64),c=>c.charCodeAt(0));
  const id=7+18*4+2*i;
  object(id,'<< /Length '+data.length+' /Length1 '+data.length+' >>',data);
  object(id+1,'<< /Type /FontDescriptor /FontName /'+font.name+' /Flags '+[32,32,34,33][i]+' /FontBBox ['+font.bbox.join(' ')+'] /ItalicAngle 0 /Ascent '+font.asc+' /Descent '+font.desc+' /CapHeight '+font.cap+' /StemV 85 /FontFile2 '+id+' 0 R >>');
  object(3+i,'<< /Type /Font /Subtype /TrueType /BaseFont /'+font.name+' /FontDescriptor '+(id+1)+' 0 R /FirstChar 32 /LastChar 255 /Widths ['+font.widths.join(' ')+'] /Encoding /WinAnsiEncoding >>')
 });
 const measure=(t,z,font=1)=>Array.from(t).reduce((v,c)=>v+(pdfFonts[font-1].widths[c.charCodeAt(0)-32]||555)*z/1000,0);
 const W=360,H=556,green='0.059 0.224 0.176',gold='0.53 0.36 0.11',red='0.60 0.18 0.09',paper='0.985 0.978 0.944',cream='1 0.997 0.972',mute='0.273 0.343 0.301',light='0.84 0.84 0.76',blue='0.13 0.26 0.53';
 const clean=t=>String(t).replace(/[‘’]/g,"'").replace(/[–—]/g,'-').replace(/[“”]/g,'"').replace(/[()\\]/g,c=>'\\'+c).replace(/·/g,'\\267');
 for(let h of range){
  const base=7+h*4,photo=images[h],num=String(h+1).padStart(2,'0'),hole=holes[h];
  pages.push(base+' 0 R');
  object(base+1,'<< /Type /XObject /Subtype /Image /Width 1600 /Height 640 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+photo.length+' >>',photo);
  let out='';
  const draw=s=>out+=s+'\n';
  const rect=(x,y,w,height,c)=>draw(c+' rg '+x+' '+(H-y-height)+' '+w+' '+height+' re f');
  const txt=(x,y,t,z=11,font=1,c=green)=>draw('BT /F'+font+' '+z+' Tf '+c+' rg '+x+' '+(H-y)+' Td ('+clean(t)+') Tj ET');
  const line=(x,y,a,b,c,w=1,dash='')=>draw(c+' RG '+w+' w ['+dash+'] 0 d '+x+' '+(H-y)+' m '+a+' '+(H-b)+' l S');
  const dot=(x,y,r,c,stroke=cream)=>{
   let b=r*.5523;y=H-y;draw(c+' rg '+stroke+' RG 1.15 w [] 0 d '+(x+r)+' '+y+' m '+[x+r,y+b,x+b,y+r,x,y+r].join(' ')+' c '+[x-b,y+r,x-r,y+b,x-r,y].join(' ')+' c '+[x-r,y-b,x-b,y-r,x,y-r].join(' ')+' c '+[x+b,y-r,x+r,y-b,x+r,y].join(' ')+' c B')
  };
  const wrap=(text,x,y,size,limit,leading)=>{
   let row='',wide=0;
   for(let word of text.split(' ')){
    let w=measure(word,size);
    if(wide+w>limit&&row){txt(x,y,row,size,1,mute);y+=leading;row='';wide=0}
    row+=(row?' ':'')+word;wide+=w+size*.28
   }
   txt(x,y,row,size,1,mute);return y
  };
  rect(0,0,W,H,paper);rect(0,0,W,32,green);
  txt(16,21,'Springdale Golf',16,3,cream);txt(214,20,'CANTON, NORTH CAROLINA',8.7,4,'0.91 0.79 0.56');
  txt(16,66,'Hole '+num,30,3);txt(137,62,hole[5],Math.min(16,205/measure(hole[5],1,3)),3);
  const ox=10,oy=79,k=.34;
  draw('q 340 0 0 136 10 '+(H-oy-136)+' cm /Hole Do Q');
  const [ax,ay,bx,by]=hole[3],plans=players.map(p=>bookPlan(p,h));
  function mark(x,y,label,c){
   let xx=ox+k*x,yy=oy+k*(mid(h,x)+y);
   const points=plans.map(q=>[ox+k*(890-q.left*790/yard[0][h]),oy+k*mid(h,890-q.left*790/yard[0][h])]);
   if(points.some(([x,y])=>Math.hypot(xx-x,yy-y)<14)||Math.hypot(xx-gx,yy-gy)<13){
    const y1=yy+(yy<oy+61?20:-20);
    line(xx,yy,xx,y1,cream,2.3);line(xx,yy,xx,y1,c,1);yy=y1
   }
   dot(xx,yy,6.3,c);txt(xx-(label==='!'?1.4:3.2),yy+3.2,label,9.3,2,cream)
  }
  const gx=ox+890*k,gy=oy+mid(h,890)*k;
  players.forEach((p,i)=>{
   let q=plans[i],c=i?blue:green,x=teeX(h,p.t),y=teeY(h,x),lx=x+q.fly*790/yard[0][h],ly=mid(h,lx);
   const off=players.length===1?0:i?3:-3,X=ox+k*x,Y=oy+k*y+off,L=ox+k*lx,V=oy+k*ly+off;
   line(X,Y,L,V,cream,2.7);line(X,Y,L,V,c,1.55,'5 2');
   if(!q.one&&q.left>0){line(L,V,gx,gy,cream,1.9);line(L,V,gx,gy,c,1,'2 2')}
   dot(X,Y,2.8,c);if(q.left>0)dot(L,V,4.1,c)
  });
  line(gx,gy,gx,gy-20,green,1.3);
  draw(red+' rg '+gx+' '+(H-gy+21)+' m '+(gx+13)+' '+(H-gy+17)+' l '+gx+' '+(H-gy+13)+' l h f');
  mark(ax,ay,'S',green);mark(bx,by,'!',red);
  txt(16,230,'S   Safer target',10,2);txt(122,230,'!   '+hole[7],10,2,red);txt(281,230,'NOT TO SCALE',8.4,4,mute);
  players.forEach((p,i)=>{
   const q=plans[i],top=243+i*77,c=i?blue:green,marker=box(p.t,h);
   rect(14,top,332,70,i?'0.91 0.935 0.963':'0.905 0.932 0.87');rect(14,top,3,70,c);
   txt(24,top+15,names[i+first]+'  /  '+tees[p.t]+(marker!==p.t?' ('+tees[marker]+')':'')+'  /  '+q.distance+' yd',10.3,2,c);
   txt(203,top+15,'PAR '+par[p.g][h]+'   SI '+si[p.g][h]+'   CH '+fmt(course(p)),9.6,4,c);
   txt(24,top+32,'TEE SHOT',8.3,4,mute);txt(173,top+32,q.one?'TARGET':q.choice==='Lay up'?'SECOND SHOT':'APPROACH',8.3,4,mute);
   let teeName=q.one?q.start:q.start+' · '+q.fly+' yd';
   txt(24,top+47,teeName,12,2,c);
   txt(173,top+47,q.one?(q.plays>p.carry?'Plan two shots':q.plays+' yd playing length'):q.clubLine,11.3,2,c);
   txt(24,top+62,sex[p.g]+' · '+p.carry+' yd carry',9.4,1,mute);
   txt(173,top+62,q.one?'Card distance '+q.distance+' yd':q.choice==='Lay up'?q.left+' yd left · check the carry':q.plays!==q.left?'Plays like '+q.plays+' yd':'No slope adjustment',9.5,1,mute);
  });
  if(players.length===1){
   const p=players[0],q=plans[0];txt(16,334,'ROUND NOTES',9.2,4,gold);
   txt(16,353,'Index '+idx(p)+'    /    '+tees[p.t]+' tees    /    Rating '+rating[p.g][p.t][0].toFixed(1)+'    /    Slope '+rating[p.g][p.t][1],11,1);
   txt(16,376,'Score  _______      Putts  _______      Fairway  _______',11,1,mute);
  }
  txt(16,414,'Caddie notes',17,3);
  let last=wrap(hole[6],16,432,11.8,326,15);
  if(last>495)throw Error('Note overflow on '+num);
  line(16,504,344,504,light,.8);
  txt(16,520,'Watch the official flyover',10.5,2,gold);line(16,523,16+measure('Watch the official flyover',10.5,2),523,gold,.5);
  txt(230,520,(h<9?'FRONT':' BACK')+' NINE   '+num+' / 18',9.6,4);
  txt(16,541,'Carry only. Club and slope estimates are illustrative. Verify hazards with cart GPS.',8.3,1,mute);
  object(base+3,'<< /Type /Annot /Subtype /Link /Rect [14 30 150 49] /Border [0 0 0] /A << /S /URI /URI ('+flyovers[h]+') >> >>');
  const code=enc.encode(out);
  object(base+2,'<< /Length '+code.length+' >>',code);
  object(base,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 360 556] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> /XObject << /Hole '+(base+1)+' 0 R >> >> /Contents '+(base+2)+' 0 R /Annots ['+(base+3)+' 0 R] >>')
 }
 object(2,'<< /Type /Pages /Count 18 /Kids ['+pages.join(' ')+'] >>');
 const xref=length;
 put('xref\n0 '+offset.length+'\n0000000000 65535 f \n');
 for(let i=1;i<offset.length;i++)put(String(offset[i]).padStart(10,'0')+' 00000 n \n');
 put('trailer\n<< /Size '+offset.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(pdf,{type:'application/pdf'})
}
