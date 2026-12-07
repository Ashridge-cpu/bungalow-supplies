/* Bungalow Supplies — recipe link importer (parser + fetcher). No accounts, no keys.
   Only the recipe page address is ever sent anywhere; never the household code or any list data. */
(function(root){
'use strict';
const FRAC={'½':.5,'¼':.25,'¾':.75,'⅓':.33,'⅔':.67,'⅛':.125,'⅜':.375,'⅝':.625,'⅞':.875,'⅕':.2};
const FRACRX='[½¼¾⅓⅔⅛⅜⅝⅞⅕]';

/* ---------- small text helpers ---------- */
function decode(s){if(s==null)return '';s=String(s);if(!/[&<]/.test(s))return s;
 if(typeof document!=='undefined'){const t=document.createElement('textarea');t.innerHTML=s.replace(/<[^>]*>/g,' ');return t.value}
 return s.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>')}
function clean(s){return decode(s).replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/[*_`]{1,3}/g,'').replace(/[\u00a0\u2009\u202f]/g,' ').replace(/\s+/g,' ').trim()}
function fracs(s){
 s=s.replace(new RegExp('(\\d+)\\s*('+FRACRX+')','g'),(m,a,b)=>String(+a+FRAC[b]));
 s=s.replace(new RegExp('('+FRACRX+')','g'),(m,b)=>String(FRAC[b]));
 s=s.replace(/(\d+)\s+(\d+)\/(\d+)/g,(m,a,b,c)=>String(+a+ +b/+c));
 s=s.replace(/\b(\d+)\/(\d+)\b/g,(m,b,c)=>String(+(+b/+c).toFixed(2)));
 return s}
const num=n=>{n=+n;return String(+n.toFixed(2))};
const IMP_ALT=new RegExp('\\s*/\\s*(?:[\\d.\\s\\-–]+(?:lb|lbs|oz|fl\\s*oz|pints?|pt|inch|inches|in)\\b\\.?)+','gi');

/* ---------- ingredient tidy ---------- */
const SIZEADJ=/^(?:large|medium|small|big|fresh|ripe|good(?:-quality)?|free-range|organic|higher-welfare|dry-cured|extra-large|heaped|level|generous|thick|thin)\s+/i;
const TRAIL=/(?:\s+(?:and|or|then|finely|roughly|thinly|coarsely|freshly|lightly|well|very|just|peeled|chopped|diced|sliced|grated|crushed|minced|trimmed|picked|halved|quartered|shredded|torn|washed|drained|rinsed|deseeded|skinned|boned|beaten|melted|softened|cubed|cut|into|in|half|pieces|chunks|to|serve|taste|garnish|drizzle|finish|if|you|like|needed|optional|extra|plus|for|the|top|dusting|frying|greasing|spare))+$/i;
const PREP=/^\s*(?:finely|roughly|thinly|coarsely|freshly|lightly|well|peeled|chopped|diced|sliced|grated|crushed|minced|trimmed|picked|halved|quartered|shredded|torn|washed|drained|rinsed|deseeded|skinned|boned|beaten|melted|softened|cubed|cut|skinless|boneless|plus|to |for |at |cooked|ripe|leftover)/i;
const CONT={tin:'tins',can:'tins',pack:'packs',packet:'packs',bottle:'bottles'};
const CONTRX='(tin|can|jar|pack|packet|bag|pot|carton|bottle|tub|block|bar|tube|sachet)';
const MEASURE='tsp|tbsp|teaspoons?|tablespoons?|dessertspoons?|cups?|pinch(?:es)?|handfuls?|bunch(?:es)?|sprigs?|cloves?|sticks?|stalks?|slices?|rashers?|pieces?|knobs?|dash(?:es)?|splashes|splash|drizzle|heads?|cm|mm|inch|inches';
const BASICWORDS=/\b(sea|flaky|freshly|ground|black|white|cold|hot|boiling|warm|fine|table|coarse|iced|cracked|maldon|kosher)\b\s*/g;
function isBasic(name){const n=name.toLowerCase().replace(BASICWORDS,'').replace(/\s+/g,' ').trim();return /^(salt|pepper|salt and pepper|pepper and salt|salt & pepper|water|ice|ice cubes|ice water|water to cook)$/.test(n)}
const SPOON={tsp:'tsp',teaspoon:'tsp',teaspoons:'tsp',tbsp:'tbsp',tablespoon:'tbsp',tablespoons:'tbsp'};

function tidy(raw){
 let s=clean(raw);if(!s)return null;
 s=s.replace(/^[-*•▪◦]\s+/,'');
 s=fracs(s).replace(IMP_ALT,'');
 const optional=/\boptional\b/i.test(s);
 s=s.replace(/\([^)]*\)/g,' ').replace(/\s+/g,' ').trim();
 s=s.replace(/^(?:juice|zest|juice and zest|zest and juice|grated zest|finely grated zest)\s+of\s+/i,'');
 // cut chopping/prep notes after a comma, unless the comma is just listing alternatives ("chicken, beef or lamb stock")
 const ci=s.indexOf(',');if(ci>0){const rest=s.slice(ci+1);if(!PREP.test(rest)&&/^\s*(?:[a-z-]+\s+)?(?:or|and)\s/i.test(rest))s=s.replace(/,/g,'');else s=s.slice(0,ci)}
 s=s.replace(/\s*[;–—]\s.*$/,'').replace(/\s+plus\b.*$/i,'').replace(/\s+(?:to|for)\s+(?:serve|taste|garnish|drizzling|dusting|frying|greasing|finish|top|brush)\b.*$/i,'').trim();
 let qty=null,unit='',note=[],name=s,m;
 // words → numbers
 s=s.replace(/^(?:half an?|half)\s+/i,'0.5 ').replace(/^(a|an|one)\s+(?=\d|pinch|handful|bunch|knob|dash|splash|drizzle|sprig|clove|slice|piece|small|large)/i,'1 ').replace(/^(a|an|one)\s+/i,'1 ')
  .replace(/^two\s+/i,'2 ').replace(/^three\s+/i,'3 ').replace(/^four\s+/i,'4 ').replace(/^five\s+/i,'5 ').replace(/^six\s+/i,'6 ');
 s=s.replace(/^(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)\s*/,(x,a,b)=>b+' ').replace(/^(\d+(?:\.\d+)?)(?=[a-z])/i,'$1 ');
 // size words that sit between number and unit ("1 small pack", "2 large handfuls")
 let pre=s.match(/^(\d+(?:\.\d+)?)\s+(?:small|large|big|medium|heaped|level|generous)\s+(?=pack|packet|bag|handful|bunch|pot|tin|can|tub|tsp|tbsp)/i);
 if(pre){s=pre[1]+' '+s.slice(pre[0].length);note.push(pre[0].replace(/^[\d.]+\s+/,'').trim())}
 if(/^(?:small|large|big)\s+(?:pack|packet|bag|handful|bunch|pot)\b/i.test(s)){const w=s.match(/^(\w+\s+\w+)/)[1];note.push(w.toLowerCase());s=s.slice(w.length).replace(/^s?\s*(?:of\s+)?/i,'')}
 if((m=s.match(new RegExp('^(\\d+(?:\\.\\d+)?)\\s*x\\s*(\\d+(?:\\.\\d+)?)\\s*(g|kg|ml|l|cl)\\s*'+CONTRX+'s?\\b\\s*(?:of\\s+)?(.*)$','i')))){
  qty=+m[1];const c=m[4].toLowerCase();unit=CONT[c]||'';note.push(m[2]+m[3].toLowerCase()+(unit?'':' '+c));name=m[5]}
 else if((m=s.match(new RegExp('^(\\d+(?:\\.\\d+)?)\\s*(g|kg|ml|l|cl)\\s+'+CONTRX+'s?\\b\\s*(?:of\\s+)?(.*)$','i')))){
  qty=1;const c=m[3].toLowerCase();unit=CONT[c]||'';note.push(m[1]+m[2].toLowerCase()+(unit?'':' '+c));name=m[4]}
 else if((m=s.match(new RegExp('^(\\d+(?:\\.\\d+)?)\\s*(?:x\\s*)?'+CONTRX+'s?\\b\\s*(?:of\\s+)?(.*)$','i')))){
  qty=+m[1];const c=m[2].toLowerCase();unit=CONT[c]||'';if(!unit)note.push(c==='tube'?'tube':'');name=m[3]}
 else if((m=s.match(/^(\d+(?:\.\d+)?)\s*(oz|ounces?)\b\.?\s*(?:of\s+)?(.*)$/i))){qty=Math.max(5,Math.round(m[1]*28.35/5)*5);unit=qty>=1000?'kg':'g';if(unit==='kg')qty=+(qty/1000).toFixed(2);name=m[3]}
 else if((m=s.match(/^(\d+(?:\.\d+)?)\s*(lbs?|pounds?)\b\.?\s*(?:of\s+)?(.*)$/i))){qty=+(m[1]*.4536).toFixed(2);unit='kg';name=m[3]}
 else if((m=s.match(/^(\d+(?:\.\d+)?)\s*fl\.?\s*oz\b\.?\s*(?:of\s+)?(.*)$/i))){qty=Math.round(m[1]*28.4/5)*5;unit='ml';name=m[2]}
 else if((m=s.match(/^(\d+(?:\.\d+)?)\s*(kg|g|ml|l|litres?|liters?|pints?|cl)\b\.?\s*(?:of\s+)?(.*)$/i))){
  const u=m[2].toLowerCase();qty=+m[1];
  if(u==='cl'){qty*=10;unit='ml'}else if(/^lit/.test(u)||u==='l')unit='L';else if(/^pint/.test(u))unit='pints';else unit=u;name=m[3]}
 else if((m=s.match(new RegExp('^(\\d+(?:\\.\\d+)?)\\s*('+MEASURE+')\\b\\.?\\s*(?:of\\s+)?(.*)$','i')))){
  const u=m[2].toLowerCase();note.push(num(m[1])+' '+(SPOON[u]||u));name=m[3];
  if(/^(cm|mm|inch|inches)$/.test(u))name=name.replace(/^(?:piece|stick|length)\s+(?:of\s+)?/i,'')}
 else if((m=s.match(/^(\d+(?:\.\d+)?)\s+(.*)$/))){qty=Math.max(1,Math.ceil(+m[1]-1e-9));name=m[2]}
 else name=s;
 if(qty!=null&&!unit&&qty<1)qty=1;
 if(qty!=null&&!unit)qty=Math.ceil(qty-1e-9);
 name=name.replace(/^of\s+/i,'');
 for(let i=0;i<4&&SIZEADJ.test(name);i++)name=name.replace(SIZEADJ,'');
 name=name.replace(/\bfreshly ground\b/ig,'ground').replace(/\s+leaves picked\b.*$/i,' leaves').replace(TRAIL,'').replace(/^[\s\-–,;:.]+|[\s\-–,;:.]+$/g,'').replace(/\s+/g,' ');
 name=name.replace(/^(ground )?(black |white )?pepper$/i,m=>m).replace(/^salt and ground black pepper$/i,'salt and pepper').replace(/^salt and ground pepper$/i,'salt and pepper');
 if(!name||/^(?:to|for|the|and|or)$/i.test(name))return null;
 name=name.replace(/^(\d)/,'item $1');
 if(unit==='tins'&&/^tomatoes$/i.test(name))name='chopped tomatoes';
 const tinned=unit==='tins'&&/tomato/i.test(name)&&!/tinned|chopped|pur[eé]e|paste|passata|sun/i.test(name);
 const basic=isBasic(name);
 if(optional)note.push('optional');
 note=note.filter(Boolean);
 const nl=name.toLowerCase();
 const dispName=nl.charAt(0)===name.charAt(0)?name.charAt(0).toUpperCase()+name.slice(1):name;
 let line=(qty!=null?(['g','kg','ml','L'].includes(unit)?num(qty)+unit+' ':num(qty)+' '+(unit?unit+' ':'')):'')+name.replace(/[(),]/g,' ').replace(/\s+/g,' ').trim();
 if(note.length)line+=' ('+note.join('; ').replace(/,/g,'')+')';
 return {raw:clean(raw),line,name:dispName,qty,unit,note:note.join('; '),basic,cat:tinned?'pantry':null};
}
function tidyAll(list){const out=[],seen=new Set();(list||[]).forEach(r=>{const t=tidy(r);if(!t)return;const k=t.line.toLowerCase();if(seen.has(k))return;seen.add(k);out.push(t)});return out}

/* ---------- page parsing ---------- */
function isRecipeNode(n){const t=n&&n['@type'];return !!t&&(Array.isArray(t)?t:[t]).some(x=>/(^|\/)Recipe$/i.test(String(x)))}
function findRecipe(node,depth){
 if(!node||typeof node!=='object'||depth>8)return null;
 if(Array.isArray(node)){for(const x of node){const r=findRecipe(x,depth+1);if(r)return r}return null}
 if(isRecipeNode(node)&&(node.recipeIngredient||node.ingredients))return node;
 for(const k of ['@graph','mainEntity','mainEntityOfPage','itemListElement','item','hasPart']){if(node[k]){const r=findRecipe(node[k],depth+1);if(r)return r}}
 for(const k in node){if(k[0]==='@')continue;const v=node[k];if(v&&typeof v==='object'){const r=findRecipe(v,depth+1);if(r)return r}}
 return null}
function ingList(v){if(v==null)return [];if(typeof v==='string')return v.split(/\r?\n/);if(Array.isArray(v))return v.map(x=>typeof x==='string'?x:(x&&(x.text||x.name))||'');return []}
function pageTitle(doc){const g=s=>{const e=doc.querySelector(s);return e?(e.getAttribute('content')||e.textContent||'').trim():''};
 return g('meta[property="og:title"]')||g('h1')||g('title')}
function tidyTitle(t){t=clean(t||'');t=t.replace(/\s*[|–—]\s*.*$/,'').replace(/\s+-\s+(?:BBC.*|Good Food.*|.*Magazine.*|Jamie Oliver.*)$/i,'').replace(/\s+recipe$/i,'').trim();return t}
function fromJsonLd(doc){
 const scripts=[...doc.querySelectorAll('script[type="application/ld+json"]')];
 for(const sc of scripts){let d;const txt=sc.textContent||'';
  try{d=JSON.parse(txt)}catch(e){try{d=JSON.parse(txt.replace(/[\u0000-\u001f]+/g,' '))}catch(e2){continue}}
  const r=findRecipe(d,0);if(!r)continue;
  const ing=ingList(r.recipeIngredient||r.ingredients).map(clean).filter(Boolean);
  if(ing.length)return {title:tidyTitle(clean(r.name||'')||pageTitle(doc)),raw:ing,how:'jsonld'}}
 return null}
function fromMicrodata(doc){
 const els=[...doc.querySelectorAll('[itemprop="recipeIngredient"],[itemprop="ingredients"]')];
 const ing=els.map(e=>clean(e.textContent)).filter(Boolean);
 if(ing.length)return {title:tidyTitle(pageTitle(doc)),raw:ing,how:'microdata'};return null}
function fromMarkup(doc){
 // 1) known recipe-plugin / class-name patterns
 const sels=['.wprm-recipe-ingredient','.tasty-recipes-ingredients li','.mv-create-ingredients li','.ingredients-list li','.recipe-ingredients li','.ingredients li','.ingredient-list li','[class*="ingredients"] li','[class*="Ingredients"] li','[class*="ingredient"] li','li[class*="ingredient"]'];
 for(const sel of sels){const els=[...doc.querySelectorAll(sel)];const ing=els.map(e=>clean(e.textContent)).filter(x=>x&&x.length<200);if(ing.length>=2)return {title:tidyTitle(pageTitle(doc)),raw:ing,how:'markup'}}
 // 2) the list that follows an "Ingredients" heading
 const heads=[...doc.querySelectorAll('h1,h2,h3,h4,h5,h6,strong,b')].filter(h=>/^\s*ingredients\s*:?\s*$/i.test(h.textContent));
 for(const h of heads){const ing=[];let n=h.closest('h1,h2,h3,h4,h5,h6')||h;let steps=0;
  while((n=n.nextElementSibling)&&steps++<12){if(/^H[1-6]$/.test(n.tagName)&&!/^\s*for\b/i.test(n.textContent))break;
   if(/^(UL|OL)$/.test(n.tagName))n.querySelectorAll('li').forEach(li=>ing.push(clean(li.textContent)));else n.querySelectorAll&&n.querySelectorAll('li').forEach(li=>ing.push(clean(li.textContent)))}
  if(ing.filter(Boolean).length>=2)return {title:tidyTitle(pageTitle(doc)),raw:ing.filter(Boolean),how:'markup'}}
 return null}
function parseHtml(html){
 if(!html||html.length<50)return null;
 const doc=new DOMParser().parseFromString(html,'text/html');
 return fromJsonLd(doc)||fromMicrodata(doc)||fromMarkup(doc)}
const NOISE=/^(units?:?|metric|us|imperial|share\b|tip\b|tips\b|recipe tips|how-to videos?|advertisement|ad\b|kcal|fat\b|saturates|carbs|sugars|fibre|protein|salt\s+\d|serves\b|prep:|cook:)/i;
function parseMarkdown(md){
 if(!md)return null;
 const lines=md.split(/\r?\n/);let title='';
 const tm=md.match(/^Title:\s*(.+)$/m);if(tm)title=tm[1];
 else{const h=lines.find(l=>/^#\s+\S/.test(l));if(h)title=h.replace(/^#\s+/,'')}
 for(let i=0;i<lines.length;i++){
  const hm=lines[i].match(/^(#{1,6})\s*ingredients\b.*$/i)||lines[i].match(/^\s*\*{2}ingredients\*{2}\s*:?\s*$/i);if(!hm)continue;
  const lvl=hm[1]?hm[1].length:7,ing=[];
  for(let j=i+1;j<lines.length&&j<i+140;j++){const l=lines[j];
   const h=l.match(/^(#{1,6})\s*(.*)$/);
   if(h){const t=h[2].trim();if(/^(method|instructions?|directions?|steps?|step by step|preparation|how to make|tips?|equipment)\b/i.test(t))break;
    if(h[1].length<=lvl&&!/^(nutrition|units?)\b/i.test(t)&&!/^for\b/i.test(t))break;continue}
   if(/^\s*\*{2}[^*]+\*{2}\s*$/.test(l)&&/^(method|instructions?|directions?)/i.test(l.replace(/[*\s]/g,'')))break;
   let t=l.replace(/^\s*(?:[-*+•]|\d+[.)])\s+/,'');t=clean(t);
   if(!t||NOISE.test(t)||t.length>160)continue;
   ing.push(t)}
  if(ing.length>=2)return {title:tidyTitle(title),raw:ing,how:'markdown'}}
 return null}
function parseAny(text){
 if(!text)return null;
 if(/<html|<head|<body|<script|<div/i.test(text.slice(0,4000))||/application\/ld\+json/.test(text)){const r=parseHtml(text);if(r)return r}
 return parseMarkdown(text)}

/* ---------- address checks ---------- */
function asUrl(t){t=(t||'').trim();if(!t||/\s/.test(t))return null;if(/^https?:\/\/\S+$/i.test(t))return t;if(/^www\.[^\s.]+\.\S+$/i.test(t))return 'https://'+t;return null}
function badHost(u){let h;try{h=new URL(u).hostname.toLowerCase()}catch(e){return true}
 return h==='localhost'||/\.(local|internal|lan|home)$/.test(h)||/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h)||/^\[/.test(h)||h==='::1'||!h.includes('.')}

/* ---------- fetching: direct → r.jina.ai (HTML) → r.jina.ai (Markdown) → api.allorigins.win ---------- */
function withTimeout(ms,fn){const c=typeof AbortController!=='undefined'?new AbortController():null;const t=setTimeout(()=>c&&c.abort(),ms);
 return fn(c?c.signal:undefined).finally(()=>clearTimeout(t))}
const ROUTES=[
 {id:'direct',ms:6000,run:(u,sig)=>fetch(u,{signal:sig,credentials:'omit',referrerPolicy:'no-referrer',mode:'cors'})},
 {id:'jina-html',ms:30000,run:(u,sig)=>fetch('https://r.jina.ai/'+u,{signal:sig,credentials:'omit',referrerPolicy:'no-referrer',headers:{'X-Return-Format':'html'}})},
 {id:'jina-md',ms:30000,run:(u,sig)=>fetch('https://r.jina.ai/'+u,{signal:sig,credentials:'omit',referrerPolicy:'no-referrer'})},
 {id:'allorigins',ms:20000,run:(u,sig)=>fetch('https://api.allorigins.win/raw?url='+encodeURIComponent(u),{signal:sig,credentials:'omit',referrerPolicy:'no-referrer'})}];
async function fetchRecipe(url,opt){
 opt=opt||{};const u=asUrl(url);
 if(!u||badHost(u)){const e=new Error('badurl');e.kind='badurl';throw e}
 if(typeof navigator!=='undefined'&&navigator.onLine===false){const e=new Error('offline');e.kind='offline';throw e}
 const routes=opt.routes||ROUTES;let reached=false,tried=[];
 for(const r of routes){
  if(opt.onStep)opt.onStep(r.id);
  try{
   const text=await withTimeout(r.ms,async sig=>{const res=await r.run(u,sig);if(!res.ok)throw new Error('http '+res.status);return res.text()});
   tried.push(r.id);
   if(!text||text.length<200){continue}
   reached=true;
   const p=parseAny(text);
   if(p&&p.raw&&p.raw.length){const items=tidyAll(p.raw);if(items.length)return {title:p.title||'',items,via:r.id,how:p.how,url:u}}
  }catch(err){tried.push(r.id+':fail')}
 }
 const e=new Error(reached?'noingredients':'unreadable');e.kind=reached?'noingredients':(typeof navigator!=='undefined'&&navigator.onLine===false?'offline':'unreadable');e.tried=tried;throw e}

root.BSRecipe={tidy,tidyAll,parseHtml,parseMarkdown,parseAny,fetchRecipe,asUrl,badHost,ROUTES};
})(typeof window!=='undefined'?window:globalThis);
