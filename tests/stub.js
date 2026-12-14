(function(){
const TL='u-tl',D='u-david',S='u-sude';
const db=window.__db={
 profiles:[{id:TL,name:'Ömer Simsek',login:'oemer',role:'teamleiter',active:true,planbar:true,farbe:'#f08a17'},{id:D,name:'David',login:'david',role:'berater',active:true,planbar:true,farbe:'#1f9d55'},{id:S,name:'Sude',login:'sude',role:'berater',active:true,planbar:true,farbe:'#d6339b'}],
 days:[],assignments:[],absences:[],progress:[],vorlage:[],eigengebiete:[]};
let nid=100;if(window.__seed)Object.assign(db,window.__seed);
function q(table){let rows=[...(db[table]||[])],op=null,payload=null,opts={},single=false;const f=[];
 const api={select(){return api},eq(k,v){f.push(r=>r[k]===v);return api},gte(k,v){f.push(r=>r[k]>=v);return api},in(k,v){f.push(r=>v.includes(r[k]));return api},lte(k,v){f.push(r=>r[k]<=v);return api},order(){return api},
 maybeSingle(){single=true;return api},single(){single=true;return api},
 insert(p){op='ins';payload=p;return api},upsert(p,o){op='ups';payload=p;opts=o||{};return api},update(p){op='upd';payload=p;return api},delete(){op='del';return api},
 then(res,rej){const T=db[table]=db[table]||[];let data;const m=r=>f.every(fn=>fn(r));
  if(op==='ins'){const arr=[].concat(payload).map(r=>({id:nid++,...r}));T.push(...arr);data=arr}
  else if(op==='ups'){const keys=(opts.onConflict||'id').split(',');for(const r of [].concat(payload)){const e=T.find(x=>keys.every(k=>x[k]===r[k]));if(e){if(!opts.ignoreDuplicates)Object.assign(e,r)}else T.push({id:nid++,...r})}data=null}
  else if(op==='upd'){T.filter(m).forEach(r=>Object.assign(r,payload));data=null}
  else if(op==='del'){db[table]=T.filter(r=>!m(r));data=null}
  else data=T.filter(m);
  if(single)data=data?data[0]||null:null;
  return Promise.resolve({data:JSON.parse(JSON.stringify(data)),error:null}).then(res,rej)}};return api}
window.supabase={createClient(){return{from:q,rpc:(n,a)=>Promise.resolve({data:n==='sicherung_liste'?[{id:1,stand:new Date().toISOString(),groesse:52000}]:n==='sicherung_holen'?{stand:new Date().toISOString(),days:[]}:true,error:null}),auth:{getSession:()=>Promise.resolve({data:{session:{user:{id:window.__uid||TL}}}}),onAuthStateChange(){},signOut:()=>Promise.resolve()}}}};
})();
