// Menu "Analisa & Strategi" untuk SCM. Memakai data & fungsi global dari index.html (S, R, maxD, add, sum, f, tbl, ...).
let aP='30',aCat='',aSL='95',aAll=false,aiText='',aiBusy=false,aiCtl=null;const scmCharts={};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pctf=(v,d=1)=>v==null||!isFinite(v)?'-':(v*100).toLocaleString('id-ID',{maximumFractionDigits:d})+'%';
const dDiff=(a,b)=>Math.round((new Date(b+'T00:00:00Z')-new Date(a+'T00:00:00Z'))/864e5);
const ZV={90:1.2816,95:1.6449,98:2.0537,99:2.3263};
const css=v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const ABC_STRAT={AX:'Replenish otomatis, safety stock rendah, review mingguan',AY:'Safety stock moderat, pantau tren mingguan',AZ:'Buffer tinggi, kolaborasi forecast dengan sales/marketing',BX:'Replenish berkala dengan qty ekonomis',BY:'Review dua mingguan, SS moderat',BZ:'Buffer terbatas, PO mengikuti demand',CX:'Order jarang dalam jumlah efisien',CY:'Jaga stok minimum',CZ:'Evaluasi delisting atau order sesuai pesanan'};

function scmCompute(){
  const md=maxD(),n=+aP,a=add(md,-n+1),pb=add(a,-1),pa=add(pb,-n+1),c=S.cfg,z=ZV[aSL];
  const all=R(),cats=[...new Set(all.map(r=>S.pc[r.k]||'Tanpa kategori'))].sort();
  const rs=all.filter(r=>!aCat||(S.pc[r.k]||'Tanpa kategori')===aCat);
  const dIdx={},pIdx={};for(let i=0;i<n;i++){dIdx[add(a,i)]=i;pIdx[add(pa,i)]=i}
  const tot=new Array(n).fill(0),totP=new Array(n).fill(0),W=13,wStart=add(md,-W*7+1),mon={};
  rs.forEach(r=>{
    const o=S.sales[r.k]||{},wk=new Array(W).fill(0),dl=new Array(n).fill(0);let qp=0,last='';
    for(const d in o){const v=+o[d]||0;if(d in dIdx){dl[dIdx[d]]+=v;tot[dIdx[d]]+=v}else if(d in pIdx){qp+=v;totP[pIdx[d]]+=v}
      if(d>=wStart&&d<=md)wk[Math.floor(dDiff(wStart,d)/7)]+=v;if(d<=md){mon[d.slice(0,7)]=(mon[d.slice(0,7)]||0)+v;if(v>0&&d>last)last=d}}
    r.qa=dl.reduce((u,x)=>u+x,0);r.qp=qp;r.pcat=S.pc[r.k]||'Tanpa kategori';r.last=last;
    const mu=r.qa/n;r.sd=Math.sqrt(dl.reduce((u,x)=>u+(x-mu)**2,0)/Math.max(1,n-1));
    const wm=wk.reduce((u,x)=>u+x,0)/W;r.cv=wm>0?Math.sqrt(wk.reduce((u,x)=>u+(x-wm)**2,0)/W)/wm:Infinity;
    r.xyz=wm===0?'Z':r.cv<=0.5?'X':r.cv<=1?'Y':'Z';
    r.ssNow=r.ss*r.avg;r.ssStat=z*r.sd*Math.sqrt(r.lt);r.ssDays=r.avg>0?Math.ceil(r.ssStat/r.avg):0;
    r.maxStock=r.avg*(r.lt+r.ss+ +c.cover);r.excess=r.avg>0?Math.max(0,r.tot-r.maxStock):r.tot;
    r.orderBy=r.avg>0&&isFinite(r.doi)?add(md,Math.floor(r.doi-r.lt-r.ss)):null;r.outDate=r.avg>0&&isFinite(r.doi)?add(md,Math.floor(r.doi)):null;
    r.vend=S.vs[r.k]?.v||'Tanpa data vendor';
  });
  // ABC berdasarkan demand periode
  const qT=rs.reduce((u,r)=>u+r.qa,0);let cum=0;rs.slice().sort((x,y)=>y.qa-x.qa).forEach(r=>{const bf=qT?cum/qT:1;cum+=r.qa;r.abc=r.qa<=0?'C':bf<0.8?'A':bf<0.95?'B':'C'});
  // KPI
  const act=rs.filter(r=>r.avg>0),dem=act.reduce((u,r)=>u+r.avg,0),stock=rs.reduce((u,r)=>u+r.stock,0),tr=rs.reduce((u,r)=>u+r.tr,0),os=rs.reduce((u,r)=>u+r.os,0);
  const avail=dem?act.filter(r=>r.stock>0).reduce((u,r)=>u+r.avg,0)/dem:null;
  const lostRows=rs.filter(r=>r.stock===0&&r.avg>0).map(r=>{const from=r.last&&r.last>a?r.last:a,days=Math.max(0,dDiff(from,md));return{r,days,l:days*r.avg}}).filter(x=>x.l>0).sort((x,y)=>y.l-x.l);
  const lost=lostRows.reduce((u,x)=>u+x.l,0),excess=rs.reduce((u,r)=>u+r.excess,0),dead=rs.filter(r=>r.stock>0&&sum(r.k,add(md,-89),md)===0);
  const fc=rs.filter(r=>r.qa>0||r.qp>0),sA=fc.reduce((u,r)=>u+r.qa,0),sF=fc.reduce((u,r)=>u+r.qp,0);
  const wmape=sA&&sF?fc.reduce((u,r)=>u+Math.abs(r.qa-r.qp),0)/sA:null,bias=sA&&sF?(sF-sA)/sA:null;
  const turn=stock>0?qT*(365/n)/stock:null,doi=dem?(stock+tr)/dem:null;
  // Pipeline PO
  const skuSet=new Set(rs.map(r=>r.k)),byK=Object.fromEntries(rs.map(r=>[r.k,r]));
  const osPO=S.po.filter(p=>p.st==='os'&&skuSet.has(p.sku)).map(p=>({...p,age:Math.max(0,dDiff(p.dt,today)),lt:byK[p.sku].lt}));
  const lateOS=osPO.filter(p=>p.age>p.lt);
  const aging=[['0–7 hari',0,7],['8–14 hari',8,14],['15–30 hari',15,30],['> 30 hari',31,1e9]].map(([l,x,y])=>{const ps=osPO.filter(p=>p.age>=x&&p.age<=y);return{l,n:ps.length,q:ps.reduce((u,p)=>u+p.qty,0),late:ps.filter(p=>p.age>p.lt).length}});
  // Vendor
  const vm={};rs.forEach(r=>{const v=vm[r.vend]||={v:r.vend,sku:0,dem:0,vs:0,short:0,osq:0,osn:0,late:0,age:0,need:0};v.sku++;v.dem+=r.avg;v.vs+=S.vs[r.k]?.q||0;if(r.qty>0){v.need++;if(S.vs[r.k]&&S.vs[r.k].q<r.qty)v.short++}});
  osPO.forEach(p=>{const v=vm[byK[p.sku].vend];v.osq+=p.qty;v.osn++;v.age+=p.age;if(p.age>p.lt)v.late++});
  const vendors=Object.values(vm).sort((x,y)=>y.dem-x.dem);
  // Kategori
  const cm={};rs.forEach(r=>{const k=cm[r.pcat]||={k:r.pcat,sku:0,qa:0,qp:0,err:0,stock:0,excess:0,st:{Habis:0,Kritis:0,'Re-order':0,Aman:0,Overstock:0}};k.sku++;k.qa+=r.qa;k.qp+=r.qp;k.err+=Math.abs(r.qa-r.qp);k.stock+=r.tot;k.excess+=r.excess;k.st[r.st[0]]++});
  const catRows=Object.values(cm).sort((x,y)=>y.qa-x.qa);
  // Matriks ABC-XYZ
  const mx={};['A','B','C'].forEach(x=>['X','Y','Z'].forEach(y=>mx[x+y]={n:0,q:0,s:0}));rs.forEach(r=>{const m=mx[r.abc+r.xyz];m.n++;m.q+=r.qa;m.s+=r.tot});
  const months=Object.entries(mon).sort().slice(-7);
  return{md,n,a,pa,pb,rs,cats,tot,totP,qT,qP:rs.reduce((u,r)=>u+r.qp,0),act,dem,stock,tr,os,avail,lost,lostRows,excess,dead,wmape,bias,turn,doi,osPO,lateOS,aging,vendors,catRows,mx,months,z};
}

function scmAnalyze(K){
  const ins=[],recs=[],I=(lv,area,title,text)=>ins.push({lv,area,title,text}),Rc=(p,area,title,text)=>recs.push({p,area,title,text});
  const rs=K.rs,c=S.cfg,list=(a,n=5)=>a.slice(0,n).map(r=>r.k).join(', ')+(a.length>n?` +${a.length-n} lainnya`:'');
  if(!rs.length)return{ins,recs};
  const g=K.qP>0?K.qT/K.qP-1:null;
  if(g!=null){const ch=K.catRows.map(x=>[x.k,x.qa-x.qp]).sort((x,y)=>Math.abs(y[1])-Math.abs(x[1]))[0];
    I(g>0.05?'good':g<-0.05?'bad':'warn','Demand',g>=0?`Demand naik ${pctf(g)}`:`Demand turun ${pctf(-g)}`,`Total keluar ${f(K.qT)} unit vs ${f(K.qP)} unit pada ${K.pa} s/d ${K.pb}.${ch&&ch[1]?` Perubahan terbesar dari kategori ${ch[0]} (${ch[1]>0?'+':''}${f(ch[1])} unit).`:''}`);
    if(g>0.15)Rc(2,'Demand','Naikkan rencana pasokan mengikuti demand',`Demand tumbuh ${pctf(g)}. Avg/hari sistem memakai ${c.win} hari terakhir; pastikan PO kategori ${ch?ch[0]:''} cukup untuk lead time + cover, dan konfirmasi kapasitas vendor.`);
    if(g<-0.15)Rc(2,'Demand','Tahan PO pada SKU yang melambat',`Demand turun ${pctf(-g)}. Kurangi qty PO baru atau tunda pengiriman untuk SKU kelas B/C agar stok tidak menumpuk.`);
  }else I('info','Demand','Belum ada data periode pembanding',`Upload penjualan ${K.pa} s/d ${K.pb} agar pertumbuhan demand bisa dihitung.`);
  const ms=K.months.filter(m=>m[0]<K.md.slice(0,7)).slice(-3);
  if(ms.length===3){const v=ms.map(m=>m[1]),txt=ms.map(m=>m[0]+': '+f(m[1])).join(' → ');
    if(v[2]>v[1]&&v[1]>v[0])I('good','Demand','Tren naik 3 bulan berturut-turut',txt+' unit. Amankan stok SKU kelas A untuk bulan depan.');
    if(v[2]<v[1]&&v[1]<v[0])I('bad','Demand','Tren turun 3 bulan berturut-turut',txt+' unit. Evaluasi target cover dan stok kelas C.');}
  if(K.avail!=null){I(K.avail>=0.97?'good':K.avail>=0.9?'warn':'bad','Ketersediaan',`Ketersediaan stok ${pctf(K.avail)} (berbobot demand)`,`${K.act.filter(r=>r.stock===0).length} dari ${K.act.length} SKU aktif kosong di gudang. Target umum ≥ 97% untuk SKU kelas A.`)}
  const aOut=rs.filter(r=>r.abc==='A'&&r.avg>0&&(r.st[0]==='Habis'||r.st[0]==='Kritis')&&r.os===0&&r.tr===0);
  if(aOut.length){I('bad','Stockout',`${aOut.length} SKU kelas A kritis tanpa pipeline`,`Stok habis atau DOI < lead time dan belum ada PO/in transit: ${list(aOut)}.`);Rc(1,'Stockout','Buat PO darurat untuk SKU kelas A',`${list(aOut,8)}. Minta pengiriman parsial/express dari vendor, dan pertimbangkan realokasi stok antar gudang bila ada.`)}
  const late=rs.filter(r=>r.orderBy&&r.orderBy<=K.md&&r.os===0&&r.qty>0);
  if(late.length){const q=late.reduce((u,r)=>u+r.qty,0);I('warn','Replenishment',`${late.length} SKU sudah melewati tanggal PO aman`,`Jika PO baru diterbitkan hari ini, stok berisiko habis sebelum barang datang. Total saran ${f(q)} unit.`);Rc(1,'Replenishment','Terbitkan PO hari ini',`${list(late.sort((x,y)=>x.orderBy.localeCompare(y.orderBy)),8)}. Buka menu PO → Rekomendasi PO untuk membuat dan export PO.`)}
  if(K.lost>0)I('bad','Lost sales',`Estimasi lost sales ${f(K.lost)} unit`,`Dari ${K.lostRows.length} SKU kosong selama periode ini (avg/hari × hari kosong). Terbesar: ${K.lostRows.slice(0,3).map(x=>x.r.k+' '+f(x.l)).join(', ')}.`);
  const stk=K.stock+K.tr,es=stk?K.excess/stk:0;
  if(es>0.25){I('warn','Inventori',`${pctf(es,0)} stok melebihi kebutuhan`,`${f(K.excess)} unit di atas batas maksimum (avg × (LT + SS + cover ${c.cover} hari)). Modal kerja tertahan dan risiko stok usang.`);Rc(2,'Inventori','Turunkan kelebihan stok',`Hentikan PO untuk SKU overstock, jalankan promo/bundling untuk SKU kelas C, dan negosiasikan retur atau tukar barang ke vendor.`)}
  else if(stk)I('good','Inventori',`Kelebihan stok terkendali (${pctf(es,0)})`,`${f(K.excess)} unit di atas batas maksimum.`);
  if(K.dead.length){I('warn','Inventori',`${K.dead.length} SKU stok mati`,`Tanpa penjualan 90 hari, total ${f(K.dead.reduce((u,r)=>u+r.stock,0))} unit di gudang.`);Rc(3,'Inventori','Likuidasi stok mati',`${list(K.dead.sort((x,y)=>y.stock-x.stock))}. Pertimbangkan clearance sale, bundling dengan SKU kelas A, atau write-off.`)}
  if(K.turn!=null)I(K.turn>=6?'good':K.turn>=3?'info':'warn','Inventori',`Perputaran stok ${f(K.turn)}× per tahun`,`Setara DOI agregat ${f(K.doi)} hari (stok gudang + in transit ÷ avg/hari).`);
  if(K.wmape!=null){I(K.wmape<=0.3?'good':K.wmape<=0.5?'warn':'bad','Forecast',`Error forecast (WMAPE) ${pctf(K.wmape,0)}`,`Forecast naif = demand periode sebelumnya. Bias ${K.bias>0?'+':''}${pctf(K.bias,0)} (${K.bias>0.1?'cenderung over-forecast → risiko overstock':K.bias<-0.1?'cenderung under-forecast → risiko stockout':'seimbang'}).`);
    if(K.wmape>0.5)Rc(2,'Forecast','Perbaiki akurasi forecast',`Demand sangat berfluktuasi antar periode. Pakai safety stock statistik (tabel di bawah), tandai periode campaign, dan override avg/hari untuk SKU yang diketahui akan promo.`)}
  const lowSS=rs.filter(r=>r.abc!=='C'&&r.avg>0&&r.ssStat>r.ssNow*1.5&&r.ssDays>r.ss);
  if(lowSS.length){I('warn','Parameter',`Safety stock terlalu rendah untuk ${lowSS.length} SKU A/B`,`Variasi demand menuntut SS lebih tinggi untuk service level ${aSL}%.`);Rc(2,'Parameter','Naikkan safety stock SKU volatil',`Gunakan tombol "Terapkan" pada tabel safety stock untuk ${list(lowSS)}.`)}
  const az=rs.filter(r=>r.abc==='A'),azz=az.filter(r=>r.xyz==='Z');if(az.length&&azz.length/az.length>0.3)I('warn','Parameter',`${pctf(azz.length/az.length,0)} SKU kelas A sangat fluktuatif (Z)`,`Demand mingguan tidak stabil (CV > 1). Koordinasikan jadwal campaign dengan tim marketing.`);
  const short=rs.filter(r=>r.qty>0&&S.vs[r.k]&&S.vs[r.k].q<r.qty);
  if(short.length){I('warn','Vendor',`Stok vendor kurang untuk ${short.length} SKU`,`Qty PO yang disarankan melebihi stok jadi di vendor: ${list(short)}.`);Rc(2,'Vendor','Amankan kapasitas vendor',`Konfirmasi jadwal produksi, split PO ke vendor alternatif, atau kirim bertahap untuk ${list(short,6)}.`)}
  if(K.lateOS.length){const vs=[...new Set(K.lateOS.map(p=>(S.vs[p.sku]?.v)||'tanpa vendor'))];I('bad','Pipeline PO',`${K.lateOS.length} PO outstanding melewati lead time`,`Total ${f(K.lateOS.reduce((u,p)=>u+p.qty,0))} unit. Vendor: ${vs.slice(0,5).join(', ')}.`);Rc(1,'Pipeline PO','Eskalasi PO terlambat ke vendor',`Minta konfirmasi tanggal kirim untuk ${K.lateOS.length} PO, update status ke In Transit bila sudah dikirim, dan evaluasi lead time vendor tersebut.`)}
  else if(K.osPO.length)I('good','Pipeline PO','Semua PO outstanding masih dalam lead time',`${K.osPO.length} PO, ${f(K.osPO.reduce((u,p)=>u+p.qty,0))} unit.`);
  const spike=rs.filter(r=>r.lift>=30&&r.abc!=='C'&&r.doi<r.lt+r.ss+ +c.cover);
  if(spike.length){I('info','Demand',`${spike.length} SKU lonjakan dengan cover tipis`,`Rata-rata 7 hari terakhir ≥ 30% di atas normal: ${list(spike)}.`);Rc(2,'Demand','Antisipasi lonjakan demand',`Cek apakah lonjakan karena campaign; bila berlanjut, tambah qty PO atau override avg/hari untuk ${list(spike,6)}.`)}
  const n80=(()=>{let s=0,i=0;const l=rs.map(r=>r.qa).sort((x,y)=>y-x);while(i<l.length&&s<K.qT*0.8){s+=l[i];i++}return i})();
  if(K.qT)I('info','Portofolio',`${n80} SKU (${pctf(n80/rs.length,0)}) menyumbang 80% demand`,`Fokuskan pemantauan harian dan ketersediaan vendor pada SKU kelas A.`);
  recs.sort((x,y)=>x.p-y.p);return{ins,recs};
}

function md2html(t){let h='',ul=false;const il=s=>esc(s).replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>');
  t.split('\n').forEach(raw=>{const l=raw.trimEnd();if(/^#{1,4}\s/.test(l)){if(ul){h+='</ul>';ul=false}h+=`<h4>${il(l.replace(/^#+\s/,''))}</h4>`}
    else if(/^\s*([-*•]|\d+\.)\s/.test(l)){if(!ul){h+='<ul>';ul=true}h+=`<li>${il(l.replace(/^\s*([-*•]|\d+\.)\s/,''))}</li>`}
    else if(l.trim()){if(ul){h+='</ul>';ul=false}h+=`<p>${il(l)}</p>`}});return h+(ul?'</ul>':'')}

function pScm(){
  const K=scmCompute(),rs=K.rs;window._scmK=K;
  if(!Object.keys(S.sales).length&&!Object.keys(S.stock).length)return`<div class="c"><h3>Belum ada data</h3><p>Buka menu Upload Data, atau coba dulu dengan data contoh.</p><button class="btn p" onclick="demo()">Muat data demo</button></div>`;
  const {ins,recs}=scmAnalyze(K),lb={good:'Positif',warn:'Perhatian',bad:'Kritis',info:'Info'};
  const g=K.qP>0?K.qT/K.qP-1:null,dt=v=>v==null?'':`<span class="t ${v>=0?'ok':'er'}">${v>=0?'▲':'▼'} ${pctf(Math.abs(v))}</span>`;
  const kpi=(l,v,x,tip)=>`<div class="c kp" title="${esc(tip||'')}"><div class="m">${l}</div><div class="k">${v}</div><div class="m">${x}</div></div>`;
  const opt=(arr,cur)=>arr.map(([v,l])=>`<option value="${esc(v)}" ${cur==v?'selected':''}>${esc(l)}</option>`).join('');
  const sched=rs.filter(r=>r.avg>0&&r.orderBy&&r.orderBy<=add(K.md,14)).sort((x,y)=>x.orderBy.localeCompare(y.orderBy));
  const ssRows=rs.filter(r=>r.avg>0&&r.qa>0).map(r=>({...r,gap:r.ssStat-r.ssNow})).sort((x,y)=>(x.abc+'').localeCompare(y.abc)||Math.abs(y.gap)-Math.abs(x.gap));
  const ssShow=aAll?ssRows:ssRows.slice(0,30),ssApply=ssRows.filter(r=>r.abc!=='C'&&r.ssDays>r.ss);
  const exRows=rs.filter(r=>r.excess>0).sort((x,y)=>y.excess-x.excess).slice(0,20);
  const cell=(x,y)=>{const m=K.mx[x+y],sh=K.qT?m.q/K.qT:0;return`<div class="mxc mx-${x}${y}" style="--a:${Math.min(1,0.12+sh*1.6)}"><div class="mxh"><b>${x}${y}</b><span>${m.n} SKU</span></div><div class="mxv">${pctf(sh,0)}<small> demand</small></div><div class="m">Stok ${f(m.s)} unit</div><div class="mxs">${ABC_STRAT[x+y]}</div></div>`};
  return`<div class="c"><div class="row" style="margin:0">
<label class="m">Periode analisa<br><select onchange="aP=this.value;render()">${opt([['30','30 hari terakhir'],['60','60 hari'],['90','90 hari'],['180','180 hari']],aP)}</select></label>
<label class="m">Kategori<br><select onchange="aCat=this.value;render()">${opt([['','Semua kategori'],...K.cats.map(x=>[x,x])],aCat)}</select></label>
<label class="m">Target service level<br><select onchange="aSL=this.value;render()">${opt([['90','90%'],['95','95%'],['98','98%'],['99','99%']],aSL)}</select></label>
<span class="m" style="margin-left:auto;align-self:flex-end">${K.a} s/d ${K.md} dibanding ${K.pa} s/d ${K.pb} · ${rs.length} SKU</span></div></div>
<div class="g kpis">
${kpi('Demand periode',f(K.qT),`${dt(g)} vs ${f(K.qP)}`,'Total unit keluar pada periode terpilih')}
${kpi('Ketersediaan stok',pctf(K.avail),`${K.act.filter(r=>r.stock===0).length} SKU aktif kosong`,'Porsi demand harian dari SKU yang stoknya tersedia di gudang')}
${kpi('Estimasi lost sales',f(K.lost),`unit · ${K.lostRows.length} SKU`,'Avg/hari × jumlah hari stok kosong dalam periode')}
${kpi('DOI agregat',f(K.doi),`hari · turnover ${f(K.turn)}×/thn`,'(Stok gudang + in transit) ÷ total avg/hari')}
${kpi('Kelebihan stok',f(K.excess),`unit · ${pctf((K.stock+K.tr)?K.excess/(K.stock+K.tr):0,0)} dari stok`,'Stok di atas avg × (LT + SS + target cover)')}
${kpi('Pipeline PO',f(K.os+K.tr),`OS ${f(K.os)} · transit ${f(K.tr)}`,'Qty PO outstanding + in transit')}
${kpi('PO terlambat',K.lateOS.length,`dari ${K.osPO.length} PO outstanding`,'PO outstanding yang umurnya melebihi lead time SKU')}
${kpi('Error forecast',pctf(K.wmape,0),`WMAPE · bias ${K.bias==null?'-':(K.bias>0?'+':'')+pctf(K.bias,0)}`,'Forecast naif (demand periode lalu) dibanding aktual')}
</div>
<div class="g2"><div class="c"><h3>Temuan utama</h3><div class="m">Dihitung otomatis dari data dan filter aktif, dibandingkan dengan periode sebelumnya yang sama panjang.</div><div class="ins-g">${ins.map(i=>`<div class="ins ${i.lv}"><div><span class="tag">${lb[i.lv]}</span> <span class="m">${esc(i.area)}</span></div><b>${esc(i.title)}</b><p>${esc(i.text)}</p></div>`).join('')||'<span class="m">Data belum cukup.</span>'}</div></div>
<div class="c"><h3>Rekomendasi strategi</h3><div class="m">Urutan prioritas: risiko stockout dulu, lalu efisiensi stok dan parameter.</div><ol class="recs">${recs.map(r=>`<li><span class="t ${r.p==1?'er':r.p==2?'wr':'nu'}">P${r.p}</span> <span class="m">${esc(r.area)}</span><b>${esc(r.title)}</b><span>${esc(r.text)}</span></li>`).join('')||'<li><b>Tidak ada tindakan mendesak</b><span>Kondisi stok dalam batas aman.</span></li>'}</ol><button class="btn" onclick="tab='po';sub='rec';render()">Buka Rekomendasi PO →</button></div></div>
<div class="g2"><div class="c"><h3>Tren demand</h3><div class="m">${K.n>90?'Per minggu':'Per hari'} · garis = rata-rata bergerak 7 ${K.n>90?'minggu':'hari'}, putus-putus = periode sebelumnya</div><div class="chart"><canvas id="chTrend"></canvas></div></div>
<div class="c"><h3>Proyeksi kehabisan stok</h3><div class="m">Jumlah SKU yang habis per minggu ke depan (stok gudang + in transit ÷ avg/hari), per kelas ABC</div><div class="chart"><canvas id="chOut"></canvas></div></div></div>
<div class="g2"><div class="c"><h3>Sebaran coverage stok</h3><div class="m">Unit stok (gudang + transit) menurut DOI. Batang oranye = di atas 90 hari.</div><div class="chart"><canvas id="chDoi"></canvas></div></div>
<div class="c"><h3>Kesehatan stok per kategori</h3><div class="m">Jumlah SKU per status stok</div><div class="chart"><canvas id="chCat"></canvas></div></div></div>
<div class="c"><h3>Matriks ABC–XYZ</h3><div class="m">ABC = kontribusi demand periode (A 80%, B 15%, C 5%). XYZ = kestabilan demand mingguan 13 minggu (X: CV ≤ 0,5, Y: ≤ 1, Z: &gt; 1 atau tanpa demand). Warna lebih tebal = porsi demand lebih besar.</div>
<div class="mx"><div></div><div class="mxl">X · stabil</div><div class="mxl">Y · berfluktuasi</div><div class="mxl">Z · tidak menentu</div>${['A','B','C'].map(x=>`<div class="mxl mxr">${x}</div>${['X','Y','Z'].map(y=>cell(x,y)).join('')}`).join('')}</div></div>
<div class="c"><h3>Jadwal PO (14 hari ke depan)</h3><div class="m">Tanggal PO aman = hari ini + (DOI − lead time − safety stock). Lewat tanggal ini, barang berisiko datang setelah stok habis.</div>${sched.length?tbl(['SKU','Nama','Kelas','#DOI','#LT','Perkiraan habis','PO paling lambat','#Saran qty','#Outstanding','Tindakan'],sched.map(r=>`<tr><td>${esc(r.k)}</td><td>${esc(r.nm)}</td><td>${r.abc}${r.xyz}</td><td class="r">${f(r.doi)}</td><td class="r">${r.lt}</td><td>${r.outDate}</td><td>${r.orderBy}</td><td class="r">${f(r.qty)}</td><td class="r">${f(r.os)}</td><td>${r.os>0?'<span class="t wr">Kejar PO OS</span>':r.orderBy<=K.md?'<span class="t er">PO sekarang</span>':'<span class="t nu">Jadwalkan</span>'}</td></tr>`).join('')):'<span class="m">Tidak ada SKU yang perlu PO dalam 14 hari.</span>'}</div>
<div class="c"><h3>Optimasi safety stock (service level ${aSL}%)</h3><div class="m">SS statistik = z (${K.z}) × deviasi demand harian × √lead time. SS saat ini = hari SS × avg/hari. "Terapkan" menyimpan SS per SKU dalam hari dan langsung dipakai di saran PO.</div>${ssApply.length?`<div class="row" style="margin-top:8px"><button class="btn p" onclick="scmApplyAll()">Terapkan SS statistik ke ${ssApply.length} SKU kelas A/B yang kurang</button></div>`:''}${ssRows.length?tbl(['SKU','Nama','Kelas','#Avg/hari','#Deviasi','#LT','#SS kini (hari)','#SS kini (unit)','#SS statistik (unit)','#Saran SS (hari)',''],ssShow.map(r=>`<tr><td>${esc(r.k)}</td><td>${esc(r.nm)}</td><td>${r.abc}${r.xyz}</td><td class="r">${f(r.avg)}</td><td class="r">${f(r.sd)}</td><td class="r">${r.lt}</td><td class="r">${f(r.ss)}</td><td class="r">${f(r.ssNow)}</td><td class="r">${f(r.ssStat)}</td><td class="r">${r.ssDays}</td><td>${r.ssDays!==r.ss?`<button class="btn" onclick="setOv('${esc(r.k)}','ss',${r.ssDays})">Terapkan</button>`:'<span class="m">Sesuai</span>'}</td></tr>`).join('')):'<span class="m">Belum ada SKU dengan demand.</span>'}${ssRows.length>30?`<button class="btn" style="margin-top:8px" onclick="aAll=!aAll;render()">${aAll?'Tampilkan 30 teratas':'Tampilkan semua '+ssRows.length+' SKU'}</button>`:''}</div>
<div class="g2"><div class="c"><h3>Kinerja vendor</h3><div class="m">Cover vendor = stok jadi di vendor ÷ demand/hari SKU vendor tersebut.</div>${tbl(['Vendor','#SKU','#Demand/hari','#Stok vendor','#Cover vendor (hari)','#SKU stok vendor kurang','#PO OS (unit)','#PO terlambat','#Umur OS rata²'],K.vendors.map(v=>`<tr><td>${esc(v.v)}</td><td class="r">${v.sku}</td><td class="r">${f(v.dem)}</td><td class="r">${f(v.vs)}</td><td class="r">${v.v==='Tanpa data vendor'?'-':f(v.dem?v.vs/v.dem:Infinity)}</td><td class="r">${v.short?`<span class="t wr">${v.short}</span>`:0}</td><td class="r">${f(v.osq)}</td><td class="r">${v.late?`<span class="t er">${v.late}</span>`:0}</td><td class="r">${v.osn?f(v.age/v.osn):'-'}</td></tr>`).join(''))}</div>
<div class="c"><h3>Umur PO outstanding</h3><div class="m">Dihitung dari tanggal PO sampai hari ini. Terlambat = umur melebihi lead time SKU.</div>${tbl(['Umur','#Jumlah PO','#Qty','#Terlambat'],K.aging.map(x=>`<tr><td>${x.l}</td><td class="r">${x.n}</td><td class="r">${f(x.q)}</td><td class="r">${x.late?`<span class="t er">${x.late}</span>`:0}</td></tr>`).join(''))}
<h3 style="margin-top:16px">Akurasi forecast per kategori</h3><div class="m">Forecast naif = demand periode sebelumnya. Bias positif = over-forecast.</div>${tbl(['Kategori','#Aktual','#Forecast','#WMAPE','#Bias'],K.catRows.map(x=>`<tr><td>${esc(x.k)}</td><td class="r">${f(x.qa)}</td><td class="r">${f(x.qp)}</td><td class="r">${x.qa&&x.qp?pctf(x.err/x.qa,0):'-'}</td><td class="r">${x.qa&&x.qp?pctf((x.qp-x.qa)/x.qa,0):'-'}</td></tr>`).join(''))}</div></div>
<div class="c"><h3>Kelebihan stok terbesar</h3><div class="m">Stok (gudang + transit) di atas batas maksimum avg × (LT + SS + cover). SKU tanpa demand dihitung seluruh stoknya.</div>${exRows.length?tbl(['SKU','Nama','Kelas','#Stok total','#Batas maks','#Kelebihan','#DOI','Saran'],exRows.map(r=>`<tr><td>${esc(r.k)}</td><td>${esc(r.nm)}</td><td>${r.abc}${r.xyz}</td><td class="r">${f(r.tot)}</td><td class="r">${f(r.maxStock)}</td><td class="r">${f(r.excess)}</td><td class="r">${f(r.doi)}</td><td>${r.avg===0?'Tanpa demand: clearance / retur':r.abc==='C'?'Promo / bundling, stop PO':'Stop PO sampai DOI normal'}</td></tr>`).join('')):'<span class="m">Tidak ada kelebihan stok.</span>'}</div>
<div class="c"><h3>Analisa AI</h3><div class="m">AI membaca ringkasan angka di atas (SKU, kategori, vendor, stok, PO) lalu menyusun strategi SCM dan rencana aksi 30 hari sesuai filter aktif.</div><div class="row" style="margin-top:8px"><button class="btn p" id="aiBtn" onclick="scmAI()" ${aiBusy?'disabled':''}>${aiBusy?'Menyusun…':'Buat analisa AI'}</button>${aiBusy?'<button class="btn" onclick="aiCtl&&aiCtl.abort()">Hentikan</button>':''}</div><div id="scmAi" class="ai">${aiText?md2html(aiText):'<span class="m">Tekan "Buat analisa AI" untuk mendapatkan ringkasan kondisi, risiko, dan rencana aksi.</span>'}</div></div>`;
}

function scmApplyAll(){const K=window._scmK;if(!K)return;let n=0;K.rs.filter(r=>r.abc!=='C'&&r.avg>0&&r.qa>0&&r.ssDays>r.ss).forEach(r=>{(S.ov[r.k]=S.ov[r.k]||{}).ss=r.ssDays;n++});save();toast('Safety stock '+n+' SKU diperbarui');render()}

function drawScm(){
  const K=window._scmK;if(!K||typeof Chart==='undefined'||!document.getElementById('chTrend'))return;
  Object.values(scmCharts).forEach(ch=>ch.destroy());
  const ac=css('--ac'),mu=css('--mu'),bd=css('--bd'),ok=css('--ok'),wr=css('--wr'),er=css('--er'),tx=css('--tx');
  Chart.defaults.color=mu;Chart.defaults.borderColor=bd;Chart.defaults.font.family='system-ui,-apple-system,"Segoe UI",sans-serif';
  const nf=v=>Number(v).toLocaleString('id-ID',{maximumFractionDigits:1});
  const base=(extra={})=>({responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{boxWidth:10,boxHeight:10}},tooltip:{callbacks:{label:x=>` ${x.dataset.label}: ${nf(x.raw)}`}}},scales:{x:{grid:{display:false}},y:{beginAtZero:true,ticks:{callback:nf}}},...extra});
  // Tren
  let lab=[],cur=K.tot,prv=K.totP;
  if(K.n>90){const w=Math.ceil(K.n/7),agg=arr=>{const o=new Array(w).fill(0);arr.forEach((v,i)=>o[Math.floor(i/7)]+=v);return o};cur=agg(K.tot);prv=agg(K.totP);lab=cur.map((_,i)=>add(K.a,i*7).slice(5))}else lab=K.tot.map((_,i)=>add(K.a,i).slice(5));
  const ma=cur.map((_,i)=>{const s=cur.slice(Math.max(0,i-6),i+1);return s.reduce((u,x)=>u+x,0)/s.length});
  scmCharts.t=new Chart(document.getElementById('chTrend'),{data:{labels:lab,datasets:[{type:'bar',label:'Demand',data:cur,backgroundColor:ac+'99',borderRadius:3,order:3},{type:'line',label:'Rata-rata bergerak',data:ma,borderColor:ac,borderWidth:2,pointRadius:0,tension:.3,order:1},{type:'line',label:'Periode sebelumnya',data:prv,borderColor:mu,borderDash:[4,4],borderWidth:1.5,pointRadius:0,tension:.3,order:2}]},options:base()});
  // Proyeksi habis
  const wl=['Sudah habis','Mg 1','Mg 2','Mg 3','Mg 4','Mg 5','Mg 6','Mg 7','Mg 8'],by={A:new Array(9).fill(0),B:new Array(9).fill(0),C:new Array(9).fill(0)};
  K.rs.filter(r=>r.avg>0).forEach(r=>{const i=r.tot<=0?0:Math.floor(r.doi/7)+1;if(i<=8)by[r.abc][i]++});
  scmCharts.o=new Chart(document.getElementById('chOut'),{type:'bar',data:{labels:wl,datasets:[['A',er],['B',wr],['C',mu]].map(([k,cl])=>({label:'Kelas '+k,data:by[k],backgroundColor:cl,borderRadius:2}))},options:base({scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,beginAtZero:true,ticks:{precision:0}}}})});
  // DOI buckets
  const bk=[['0–7',0,7],['8–14',7,14],['15–30',14,30],['31–60',30,60],['61–90',60,90],['91–180',90,180],['> 180',180,Infinity]],bv=new Array(bk.length+1).fill(0);
  K.rs.forEach(r=>{if(r.tot<=0)return;if(r.avg<=0){bv[bk.length]+=r.tot;return}const i=bk.findIndex(([,x,y])=>r.doi>=x&&r.doi<y);bv[i<0?bk.length-1:i]+=r.tot});
  scmCharts.d=new Chart(document.getElementById('chDoi'),{type:'bar',data:{labels:[...bk.map(b=>b[0]+' hr'),'Tanpa demand'],datasets:[{label:'Unit stok',data:bv,backgroundColor:[...bk.map(b=>b[1]>=90?wr:ac),mu],borderRadius:3}]},options:base({plugins:{legend:{display:false},tooltip:{callbacks:{label:x=>` ${nf(x.raw)} unit`}}}})});
  // Kategori
  const cr=K.catRows.slice().sort((x,y)=>y.sku-x.sku).slice(0,10),sts=[['Habis',er],['Kritis',er+'99'],['Re-order',wr],['Aman',ok],['Overstock',mu]];
  const cv=document.getElementById('chCat');cv.parentElement.style.height=Math.max(220,cr.length*34+70)+'px';
  scmCharts.c=new Chart(cv,{type:'bar',data:{labels:cr.map(x=>x.k),datasets:sts.map(([s,cl])=>({label:s,data:cr.map(x=>x.st[s]),backgroundColor:cl,borderRadius:2}))},options:base({indexAxis:'y',interaction:{mode:'index',axis:'y',intersect:false},scales:{x:{stacked:true,beginAtZero:true,ticks:{precision:0}},y:{stacked:true,grid:{display:false},ticks:{color:tx}}}})});
}

function scmSummary(K){
  const r2=v=>v==null||!isFinite(v)?null:Math.round(v*100)/100,sk=r=>({sku:r.k,nama:r.nm,kategori:r.pcat,kelas:r.abc+r.xyz,avg_harian:r2(r.avg),stok_gudang:r.stock,in_transit:r.tr,outstanding:r.os,doi:r2(r.doi),lead_time:r.lt,safety_stock_hari:r.ss,saran_po:r.qty,stok_vendor:S.vs[r.k]?.q??null});
  const {ins,recs}=scmAnalyze(K);
  return{periode:`${K.a} s/d ${K.md}`,pembanding:`${K.pa} s/d ${K.pb}`,filter_kategori:aCat||'semua',target_service_level:+aSL/100,parameter:{periode_avg_hari:S.cfg.win,safety_stock_default_hari:S.cfg.ss,target_cover_hari:S.cfg.cover,lead_time_default:S.cfg.lt},
    kpi:{jumlah_sku:K.rs.length,demand_periode:K.qT,demand_periode_lalu:K.qP,ketersediaan_berbobot_demand:r2(K.avail),estimasi_lost_sales_unit:Math.round(K.lost),stok_gudang:K.stock,in_transit:K.tr,po_outstanding:K.os,doi_agregat:r2(K.doi),turnover_tahunan:r2(K.turn),kelebihan_stok_unit:Math.round(K.excess),sku_stok_mati:K.dead.length,wmape_forecast:r2(K.wmape),bias_forecast:r2(K.bias),po_terlambat:K.lateOS.length},
    tren_bulanan:K.months.map(([m,q])=>({bulan:m,unit:q})),temuan_otomatis:ins.map(i=>i.title),rekomendasi_otomatis:recs.map(r=>r.title),
    matriks_abc_xyz:Object.fromEntries(Object.entries(K.mx).map(([k,v])=>[k,{sku:v.n,porsi_demand:r2(K.qT?v.q/K.qT:0),stok:v.s}])),
    kategori:K.catRows.slice(0,15).map(x=>({kategori:x.k,sku:x.sku,demand:x.qa,demand_lalu:x.qp,stok:x.stock,kelebihan:Math.round(x.excess),status:x.st})),
    sku_risiko_stockout:K.rs.filter(r=>r.avg>0&&r.orderBy&&r.orderBy<=add(K.md,14)).sort((x,y)=>x.orderBy.localeCompare(y.orderBy)).slice(0,20).map(sk),
    sku_kelebihan_stok:K.rs.filter(r=>r.excess>0).sort((x,y)=>y.excess-x.excess).slice(0,10).map(r=>({...sk(r),kelebihan:Math.round(r.excess)})),
    lost_sales_teratas:K.lostRows.slice(0,10).map(x=>({sku:x.r.k,nama:x.r.nm,hari_kosong:x.days,lost_unit:Math.round(x.l)})),
    vendor:K.vendors.slice(0,15).map(v=>({vendor:v.v,sku:v.sku,demand_harian:r2(v.dem),stok_vendor:v.vs,sku_stok_vendor_kurang:v.short,po_os_unit:v.osq,po_terlambat:v.late})),
    umur_po_outstanding:K.aging.map(x=>({umur:x.l,po:x.n,qty:x.q,terlambat:x.late}))};
}

async function scmAI(){
  const K=window._scmK;if(!K||!K.rs.length)return toast('Belum ada data untuk dianalisa');
  aiBusy=true;aiText='';aiCtl=new AbortController();render();
  const show=()=>{const el=document.getElementById('scmAi');if(el)el.innerHTML=md2html(aiText.replace('[[ERROR]]',''))||'<span class="m">Menyusun analisa…</span>'};show();
  try{const res=await fetch('/api/scm-ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({summary:scmSummary(K)}),signal:aiCtl.signal});
    if(!res.ok||!res.body)throw Error('http');const rd=res.body.getReader(),dec=new TextDecoder();
    for(;;){const {done,value}=await rd.read();if(done)break;aiText+=dec.decode(value,{stream:true});show()}
    if(aiText.includes('[[ERROR]]')){aiText=aiText.replace(/\n*\[\[ERROR\]\][^\n]*/,'');toast('Analisa AI gagal dibuat. Coba lagi.')}
  }catch(e){toast(e&&e.name==='AbortError'?'Analisa dihentikan':'Analisa AI gagal dibuat. Coba lagi.')}
  finally{aiBusy=false;aiCtl=null;if(tab==='scm')render()}
}
