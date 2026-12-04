/**
 * The Clara team's orders page: sign in, see confirmed orders and what happened to them (shipped, completed, refunded),
 * open one, and move it on (shipped, completed, refunded), one order at a time or several at once. Each change emails the
 * customer, and the app shows the new status. Orders that were never paid (waiting for
 * payment, or cancelled when the payment page expired) are not shown. It only shows and calls the existing
 * /admin/orders API, which lets nobody in without the admin role; this page adds no access of its own.
 *
 * Plain HTML and one inline script (no build step, no outside code). Every value from an order is put on the page as
 * text (textContent), never as HTML, so nothing a customer typed can run. Store links must be https.
 */

const STYLE = `
*{box-sizing:border-box}
body{margin:0;font-family:-apple-system,system-ui,Segoe UI,sans-serif;background:#FDF4F2;color:#2B1F22;font-size:15px;line-height:1.45}
header{display:flex;align-items:center;gap:12px;padding:14px 20px;background:#fff;border-bottom:1px solid #EADCDA;position:sticky;top:0;z-index:2}
header .logo{height:40px;width:auto;display:block}
header h1{font-family:Georgia,serif;font-weight:400;font-size:20px;margin:0;color:#9C6470;flex:1;padding-left:4px;border-left:1px solid #EADCDA;padding-left:12px}
header .who{font-size:13px;color:#71636A}
main{max-width:980px;margin:0 auto;padding:20px 16px 60px}
.card{background:#fff;border:1px solid #EADCDA;border-radius:14px;padding:18px;margin-bottom:16px}
.signin{max-width:380px;margin:40px auto}
label{display:block;font-size:13px;color:#71636A;margin:12px 0 6px}
input,select,textarea{width:100%;height:44px;padding:0 12px;border:1px solid #D8D0CF;border-radius:10px;font:inherit;background:#fff}
textarea{height:72px;padding:10px 12px;resize:vertical}
button{height:42px;padding:0 18px;border:0;border-radius:21px;background:#9C6470;color:#fff;font:inherit;font-weight:600;cursor:pointer}
button.secondary{background:#fff;color:#9C6470;border:1px solid #9C6470}
button.link{background:none;color:#9C6470;height:auto;padding:0;font-weight:500}
button:disabled{opacity:.5;cursor:default}
.error{color:#C0362F;font-size:14px;min-height:20px;margin-top:10px}
.note{color:#71636A;font-size:13px}
.tabs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.tabs button{background:#fff;color:#2B1F22;border:1px solid #EADCDA;font-weight:500;height:36px}
.tabs button.on{background:#9C6470;color:#fff;border-color:#9C6470}
table{width:100%;border-collapse:collapse}
th{text-align:left;font-size:12px;font-weight:600;color:#71636A;text-transform:uppercase;letter-spacing:.04em;padding:8px 10px;border-bottom:1px solid #EADCDA}
td{padding:12px 10px;border-bottom:1px solid #F1E7E5;vertical-align:top}
tr.row{cursor:pointer}tr.row:hover td{background:#FBF1EF}
.num{white-space:nowrap;text-align:right}
.pill{display:inline-block;padding:2px 10px;border-radius:12px;font-size:12px;font-weight:600;background:#F3E6E4;color:#7A4A55;white-space:nowrap}
.pill.paid{background:#FFE9C7;color:#8A5300}.pill.ordered_from_store{background:#EFE6FA;color:#5B3E8A}.pill.pending_payment{background:#F1F1F1;color:#555}.pill.shipped{background:#E3F0FF;color:#1F5A99}.pill.delivered{background:#E2F4E6;color:#2E6B3A}
.pill.refunded,.pill.cancelled{background:#EEE;color:#666}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
@media (max-width:720px){.grid{grid-template-columns:1fr}.hide-sm{display:none}}
h2{font-family:Georgia,serif;font-weight:400;font-size:24px;margin:0 0 4px}
h3{font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:#71636A;margin:0 0 10px}
dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0}dt{color:#71636A;font-size:13px}dd{margin:0}
.item{padding:10px 0;border-bottom:1px solid #F1E7E5}.item:last-child{border-bottom:0}
.item a{color:#9C6470}
.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}
.change{margin-top:14px;max-width:320px}
.form{margin-top:14px;padding-top:14px;border-top:1px solid #EADCDA}
ul.history{list-style:none;margin:0;padding:0}ul.history li{padding:6px 0;font-size:14px;border-bottom:1px solid #F1E7E5}
.empty{text-align:center;color:#71636A;padding:30px 0}
.check{width:36px}.check input{width:18px;height:18px;margin:0;cursor:pointer;accent-color:#9C6470}
.bulk{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:12px 14px;margin-bottom:12px;border-radius:12px;background:#F7ECEA;border:1px solid #EADCDA}
.bulk strong{margin-right:4px}.bulk select{width:auto;min-width:200px;height:40px}.bulk input{width:220px;height:40px}
.bulkResult{font-size:14px;margin:-4px 0 12px}.bulkResult.ok{color:#2E6B3A}.bulkResult li{color:#C0362F}
[hidden]{display:none!important}
`;

const BODY = `
<header><img class="logo" src="/api/v1/brand/logo.png" alt="Clara Skin AI"><h1>Orders</h1><span class="who" id="who"></span><button class="secondary" id="signout" hidden>Sign out</button></header>
<main>
  <section class="card signin" id="signin" hidden>
    <h2>Team sign-in</h2>
    <p class="note">Sign in with your Clara account. Only accounts on the Clara team can see orders.</p>
    <form id="signinForm" novalidate>
      <label for="email">Email</label><input id="email" type="email" autocomplete="username" required>
      <label for="password">Password</label><input id="password" type="password" autocomplete="current-password" required>
      <div class="error" id="signinError" role="alert"></div>
      <button type="submit" id="signinBtn">Sign in</button>
    </form>
  </section>
  <section id="listView" hidden>
    <div class="tabs" id="tabs"></div>
    <div class="bulk" id="bulk" hidden><strong id="bulkCount"></strong>
      <select id="bulkStatus" aria-label="Change selected orders to"><option value="">Change status to...</option><option value="shipped">Shipped</option><option value="delivered">Completed</option><option value="paid">Back to Confirmed</option><option value="refunded">Refunded</option></select>
      <input id="bulkNote" placeholder="Reason (needed for refunds)" hidden>
      <button id="bulkApply">Apply</button><button class="secondary" id="bulkClear">Clear selection</button></div>
    <div class="bulkResult" id="bulkResult" hidden></div>
    <div class="card"><table><thead><tr><th class="check"><input type="checkbox" id="selectAll" aria-label="Select all orders on this page"></th><th>Order</th><th class="hide-sm">Date</th><th>Customer</th><th class="hide-sm">Items</th><th class="num">Paid</th><th>Status</th></tr></thead>
    <tbody id="rows"></tbody></table><div class="empty" id="empty" hidden></div>
    <div class="actions"><button class="secondary" id="more" hidden>Show older orders</button></div></div>
  </section>
  <section id="detailView" hidden>
    <button class="link" id="back">&larr; All orders</button>
    <div id="detail"></div>
  </section>
  <div class="error" id="pageError" role="alert"></div>
</main>`;

/* The client script. Written without backticks or template placeholders so it can sit inside this file's template. */
const SCRIPT = `
var cfg=JSON.parse(document.getElementById('cfg').textContent);
var API='/api/v1';
var STATUS={pending_payment:'Awaiting payment',paid:'Confirmed',ordered_from_store:'Confirmed',shipped:'Shipped',delivered:'Completed',cancelled:'Cancelled',refunded:'Refunded'};
var ACTION={paid:'Move back to Confirmed',shipped:'Mark shipped',delivered:'Mark completed',refunded:'Mark refunded'};
var ORDER_OF={paid:1,ordered_from_store:1,shipped:2,delivered:3,refunded:4};
var TABS=[['paid','Confirmed'],['shipped','Shipped'],['delivered','Completed'],['refunded','Refunded'],['','All']];
var DELIVERY={standard:'USA/Canada standard (3-5 business days)',express:'USA/Canada express (1-2 business days)',next_day:'USA/Canada next day',intl_standard:'International standard (8-12 weeks)',intl_fast:'International fast (1-2 weeks)'};
var state={tab:'paid',next:null,selected:{},shown:[]};
function $(id){return document.getElementById(id);}
function el(tag,props,kids){var n=document.createElement(tag);if(props){for(var k in props){if(k==='text')n.textContent=props[k];else if(k==='cls')n.className=props[k];else if(k==='on')n.addEventListener('click',props[k]);else n.setAttribute(k,props[k]);}}
(kids||[]).forEach(function(c){if(c!=null)n.appendChild(typeof c==='string'?document.createTextNode(c):c);});return n;}
function money(v,cur){if(v==null)return '-';return cur==='USD'||!cur?'$'+v:v+' '+cur;}
function when(v){if(!v)return '-';var d=new Date(v);return d.toLocaleDateString(undefined,{day:'numeric',month:'short'})+' '+d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'});}
function pill(s){return el('span',{cls:'pill '+s,text:STATUS[s]||s});}
function show(view){['signin','listView','detailView'].forEach(function(v){$(v).hidden=v!==view;});$('signout').hidden=view==='signin';$('pageError').textContent='';}
function session(){try{return JSON.parse(sessionStorage.getItem('claraAdmin')||'null');}catch(e){return null;}}
function keep(s){try{if(s)sessionStorage.setItem('claraAdmin',JSON.stringify(s));else sessionStorage.removeItem('claraAdmin');}catch(e){}}
function supa(path,body){return fetch(cfg.supabaseUrl+'/auth/v1/'+path,{method:'POST',headers:{'Content-Type':'application/json',apikey:cfg.key},body:JSON.stringify(body)})
.then(function(r){return r.json().catch(function(){return{};}).then(function(d){return{ok:r.ok,d:d};});});}
function fromToken(d){return{access:d.access_token,refresh:d.refresh_token,email:(d.user&&d.user.email)||'',expires:Date.now()+((d.expires_in||3600)-60)*1000};}
function refresh(){var s=session();if(!s||!s.refresh)return Promise.resolve(null);
return supa('token?grant_type=refresh_token',{refresh_token:s.refresh}).then(function(r){if(!r.ok){keep(null);return null;}var n=fromToken(r.d);keep(n);return n;});}
function token(){var s=session();if(!s)return Promise.resolve(null);if(Date.now()<s.expires)return Promise.resolve(s);return refresh();}
function api(path,opts,retried){return token().then(function(s){if(!s){signedOut('Please sign in.');throw new Error('signed out');}
var o=opts||{};return fetch(API+path,{method:o.method||'GET',headers:Object.assign({Authorization:'Bearer '+s.access},o.body?{'Content-Type':'application/json'}:{}),body:o.body?JSON.stringify(o.body):undefined})
.then(function(r){return r.json().catch(function(){return{};}).then(function(d){
if(r.status===401&&!retried){return refresh().then(function(n){if(!n){signedOut('Your sign-in expired. Please sign in again.');throw new Error('expired');}return api(path,opts,true);});}
if(r.status===403){signedOut('This account is not on the Clara team, so it cannot see orders.');throw new Error('forbidden');}
if(!r.ok){var m=(d.error&&d.error.message)||d.message||'Something went wrong. Please try again.';throw new Error(Array.isArray(m)?m.join(' '):m);}
return d;});});});}
function signedOut(message){keep(null);$('who').textContent='';show('signin');$('signinError').textContent=message||'';}
function fail(e){if(['signed out','expired','forbidden'].indexOf(e.message)<0)$('pageError').textContent=e.message||'No connection. Check your internet and try again.';}

$('signinForm').addEventListener('submit',function(e){e.preventDefault();var email=$('email').value.trim(),pw=$('password').value;
if(!email||!pw){$('signinError').textContent='Enter your email and password.';return;}
$('signinBtn').disabled=true;$('signinError').textContent='';
supa('token?grant_type=password',{email:email,password:pw}).then(function(r){
if(!r.ok){$('signinError').textContent=r.d.error_code==='invalid_credentials'?'That email and password do not match.':(r.d.msg||r.d.error_description||'Could not sign in. Please try again.');return;}
keep(fromToken(r.d));$('password').value='';start();})
.catch(function(){$('signinError').textContent='No connection. Check your internet and try again.';})
.then(function(){$('signinBtn').disabled=false;});});
$('signout').addEventListener('click',function(){var s=session();if(s)fetch(cfg.supabaseUrl+'/auth/v1/logout',{method:'POST',headers:{apikey:cfg.key,Authorization:'Bearer '+s.access}}).catch(function(){});signedOut('');});
$('back').addEventListener('click',function(){location.hash='';});
$('more').addEventListener('click',function(){load(true);});
function selectedIds(){return Object.keys(state.selected);}
function syncBulk(){var n=selectedIds().length;$('bulk').hidden=n===0;$('bulkCount').textContent=n+(n===1?' order selected':' orders selected');
var all=$('selectAll');all.checked=state.shown.length>0&&state.shown.every(function(o){return state.selected[o.id];});all.indeterminate=n>0&&!all.checked;}
$('selectAll').addEventListener('change',function(){var on=this.checked;state.shown.forEach(function(o){if(on)state.selected[o.id]=o;else delete state.selected[o.id];});
Array.prototype.forEach.call(document.querySelectorAll('.pick'),function(b){b.checked=on;});syncBulk();});
$('bulkStatus').addEventListener('change',function(){$('bulkNote').hidden=this.value!=='refunded';});
$('bulkClear').addEventListener('click',function(){state.selected={};Array.prototype.forEach.call(document.querySelectorAll('.pick'),function(b){b.checked=false;});syncBulk();});
$('bulkApply').addEventListener('click',function(){var ids=selectedIds(),to=$('bulkStatus').value,note=$('bulkNote').value.trim(),out=$('bulkResult');
if(!to){out.hidden=false;out.className='bulkResult';out.textContent='Choose the status to change the selected orders to.';return;}
if(to==='refunded'&&!note){out.hidden=false;out.className='bulkResult';out.textContent='Add the reason for the refunds. Refund each payment in Stripe first.';return;}
var label=$('bulkStatus').options[$('bulkStatus').selectedIndex].text;
if(!window.confirm('Change '+ids.length+(ids.length===1?' order':' orders')+' to '+label+'? Each customer gets an email, and the app shows the new status.'))return;
var btn=$('bulkApply');btn.disabled=true;btn.textContent='Updating...';out.hidden=true;
api('/admin/orders/bulk-status',{method:'POST',body:note?{ids:ids,status:to,note:note}:{ids:ids,status:to}}).then(function(d){
var failed=d.results.filter(function(r){return !r.ok;});out.hidden=false;out.className='bulkResult'+(failed.length?'':' ok');out.textContent='';
out.appendChild(el('div',{text:d.changed+(d.changed===1?' order':' orders')+' changed to '+label+'. Customers have been emailed.'}));
if(failed.length){out.appendChild(el('ul',{},failed.map(function(r){return el('li',{text:'#'+(r.number||r.id)+': '+r.error});})));}
state.selected={};$('bulkStatus').value='';$('bulkNote').value='';$('bulkNote').hidden=true;syncBulk();load(false);}).catch(fail)
.then(function(){btn.disabled=false;btn.textContent='Apply';});});
window.addEventListener('hashchange',route);

function tabs(){var box=$('tabs');box.textContent='';TABS.forEach(function(t){box.appendChild(el('button',{cls:state.tab===t[0]?'on':'',text:t[1],on:function(){state.tab=t[0];state.selected={};$('bulkResult').hidden=true;tabs();load(false);}}));});}
function load(more){var q='?limit=50'+(state.tab?'&status='+state.tab:'')+(more&&state.next?'&before='+encodeURIComponent(state.next):'');
return api('/admin/orders'+q).then(function(d){var rows=$('rows');if(!more)rows.textContent='';
if(!more)state.shown=[];
d.items.filter(function(o){return o.status!=='pending_payment'&&o.status!=='cancelled';}).forEach(function(o){state.shown.push(o);
var box=el('input',{type:'checkbox',cls:'pick','aria-label':'Select order #'+o.number});box.checked=!!state.selected[o.id];
box.addEventListener('click',function(e){e.stopPropagation();});box.addEventListener('change',function(){if(box.checked)state.selected[o.id]=o;else delete state.selected[o.id];syncBulk();});
var pickCell=el('td',{cls:'check'},[box]);pickCell.addEventListener('click',function(e){e.stopPropagation();});
rows.appendChild(el('tr',{cls:'row',on:function(){location.hash='#order='+o.id;}},[pickCell,
el('td',{},[el('strong',{text:'#'+o.number})]),el('td',{cls:'hide-sm'},[when(o.paid_at||o.created_at),o.shipping_batch?el('div',{cls:'note',text:'Batch: '+o.shipping_batch}):'']),
el('td',{},[o.full_name,el('div',{cls:'note',text:o.shipping_address+' · '+(o.shipping_country||'US')})]),
el('td',{cls:'hide-sm',text:o.items.map(function(i){return i.quantity+' x '+i.name;}).join(', ')}),
el('td',{cls:'num',text:money(o.total_amount,o.currency_code)}),el('td',{},[pill(o.status)])]));});
state.next=d.next_before;$('more').hidden=!d.next_before;
syncBulk();var none=!rows.children.length;$('empty').hidden=!none;$('empty').textContent=state.tab?'No '+(STATUS[state.tab]||'').toLowerCase()+' orders.':'No orders yet.';}).catch(fail);}

function field(label,input){return el('div',{},[el('label',{text:label}),input]);}
function openForm(o,to){var box=$('form');box.textContent='';var note;
var back=ORDER_OF[to]<ORDER_OF[o.status];
var kids=[el('h3',{text:back&&to==='shipped'?'Move back to Shipped':ACTION[to]})];
if(to==='shipped'){kids.push(el('p',{cls:'note',text:back?'Use this if the order was marked completed by mistake. The customer gets an email that it is on its way.':'The customer gets an email that the order is on its way, and the app shows it as shipped.'}));}
if(to==='paid'){kids.push(el('p',{cls:'note',text:'Use this if the order was marked shipped or completed by mistake. Its later dates are cleared, and the customer gets an email that it is being prepared.'}));note=el('textarea',{placeholder:'Why (optional)'});kids.push(field('Reason',note));}
if(to==='refunded'){kids.push(el('p',{cls:'note',text:'Refund the payment in Stripe first. Marking it here only records it and emails the customer.'}));note=el('textarea',{placeholder:'Why it was refunded'});kids.push(field('Reason',note));}
if(to==='cancelled'){note=el('textarea',{placeholder:'Why it was cancelled'});kids.push(field('Reason',note));}
if(to==='delivered'){kids.push(el('p',{cls:'note',text:'Use this once the order has been delivered. The customer gets a delivered email, and the app shows it as delivered.'}));}
var err=el('div',{cls:'error'});var go=el('button',{text:'Confirm'});
go.addEventListener('click',function(){var body={status:to};if(note&&note.value.trim())body.note=note.value.trim();
if((to==='refunded'||to==='cancelled')&&!body.note){err.textContent='Add a short reason.';return;}
go.disabled=true;err.textContent='';api('/admin/orders/'+o.id+'/status',{method:'POST',body:body}).then(render).catch(function(e){err.textContent=e.message;go.disabled=false;});});
kids.push(err,el('div',{cls:'actions'},[go,el('button',{cls:'secondary',text:'Cancel',on:function(){box.textContent='';$('statusPick').value='';}})]));
kids.forEach(function(k){box.appendChild(k);});}

function render(o){var box=$('detail');box.textContent='';
var items=el('div',{cls:'card'},[el('h3',{text:'Items'})].concat(o.items.map(function(i){
var store=[i.retailer_name,i.retailer_item_id?'item '+i.retailer_item_id:null].filter(Boolean).join(' · ')||'Store not recorded';
var safe=i.retailer_url&&/^https:\\/\\/[^\\s"'<>]+$/.test(i.retailer_url);
return el('div',{cls:'item'},[el('strong',{text:i.quantity+' x '+i.brand+' '+i.name}),
el('div',{cls:'note',text:store+' · store price '+(i.store_unit_amount?money(i.store_unit_amount,o.currency_code)+' each':'unknown')+' · customer paid '+money(i.line_amount,o.currency_code)}),
safe?el('a',{href:i.retailer_url,target:'_blank',rel:'noopener noreferrer',text:'Open in store'}):null]);})).concat([
el('dl',{style:'margin-top:12px'},[el('dt',{text:'Items'}),el('dd',{text:money(o.subtotal_amount,o.currency_code)}),
el('dt',{text:'Delivery'}),el('dd',{text:(DELIVERY[o.shipping_option]||o.shipping_option)+' · '+money(o.shipping_amount,o.currency_code)}),
el('dt',{text:'Batch'}),el('dd',{text:o.shipping_batch||'Not paid yet'}),
el('dt',{text:'Paid'}),el('dd',{},[el('strong',{text:money(o.total_amount,o.currency_code)})]),
el('dt',{text:'Store cost'}),el('dd',{text:money(o.store_cost_total,o.currency_code)}),
el('dt',{text:'Margin on items'}),el('dd',{text:money(o.items_margin,o.currency_code)})])]));
var customer=el('div',{cls:'card'},[el('h3',{text:'Ship to'}),el('dl',{},[
el('dt',{text:'Name'}),el('dd',{text:o.full_name}),el('dt',{text:'Address'}),el('dd',{text:o.shipping_address}),el('dt',{text:'Country'}),el('dd',{text:o.shipping_country||'US'}),
el('dt',{text:'Phone'}),el('dd',{text:o.phone}),el('dt',{text:'Email'}),el('dd',{text:o.email}),
el('dt',{text:'Note'}),el('dd',{text:o.delivery_note||'-'})])]);
var steps=o.next_statuses.filter(function(s){return ACTION[s];}).sort(function(a,b){return ORDER_OF[a]-ORDER_OF[b];});
var pick=el('select',{id:'statusPick','aria-label':'Change status to'},[el('option',{value:'',text:'Choose a status'})].concat(steps.map(function(s){return el('option',{value:s,text:(STATUS[s]||s)+(ORDER_OF[s]<ORDER_OF[o.status]?' (move back)':'')});})));
pick.addEventListener('change',function(){if(pick.value)openForm(o,pick.value);else $('form').textContent='';});
var actions=el('div',{cls:'change'},[el('label',{'for':'statusPick',text:'Change status to'}),pick]);
var head=el('div',{cls:'card'},[el('h2',{text:'Order #'+o.number}),el('div',{},[pill(o.status),' ',el('span',{cls:'note',text:'Ordered '+when(o.created_at)+(o.paid_at?' · paid '+when(o.paid_at):'')})]),
steps.length?actions:el('p',{cls:'note',text:'Nothing more to do for this order.'}),el('div',{cls:'form',id:'form'})]);
var history=el('div',{cls:'card'},[el('h3',{text:'History'}),el('ul',{cls:'history'},o.history.map(function(h){
return el('li',{},[el('strong',{text:STATUS[h.to_status]||h.to_status}),' · '+when(h.at)+(h.by?' · '+h.by:'')+(h.note?' · '+h.note:'')]);}))]);
var emails=el('div',{cls:'card'},[el('h3',{text:'Emails'}),o.emails.length?el('ul',{cls:'history'},o.emails.map(function(m){
var label=m.kind==='team_paid'?'Team: new order':'Customer: '+({paid:'order confirmed',preparing:'being prepared',shipped:'shipped',delivered:'completed',refunded:'refunded',cancelled:'cancelled'}[m.kind]||m.kind);
var again=m.kind!=='team_paid'?el('button',{cls:'link',text:'Send again',on:function(){this.disabled=true;api('/admin/orders/'+o.id+'/emails/'+m.kind,{method:'POST'}).then(render).catch(fail);}}):null;
return el('li',{},[el('strong',{text:label}),' · '+m.status+' to '+m.to+' · '+when(m.at)+(m.error?' · '+m.error:'')+' ',again]);})):el('p',{cls:'note',text:'No emails yet.'})]);
box.appendChild(head);box.appendChild(el('div',{cls:'grid'},[items,customer]));box.appendChild(history);box.appendChild(emails);}

function route(){var m=/^#order=([0-9a-f-]{36})$/.exec(location.hash);
if(!session()){signedOut('');return;}
if(m){show('detailView');$('detail').textContent='Loading...';api('/admin/orders/'+m[1]).then(render).catch(function(e){$('detail').textContent='';fail(e);});}
else{show('listView');tabs();load(false);}}
function start(){var s=session();$('who').textContent=s?s.email:'';route();}
start();
`;

export function adminPage(nonce: string, supabaseUrl: string, publishableKey: string): string {
  // The settings go in as JSON data (not script), with "<" escaped so no value can close the tag.
  const config = JSON.stringify({ supabaseUrl, key: publishableKey }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex, nofollow"><title>Clara orders</title><style>${STYLE}</style></head>
<body>${BODY}<script type="application/json" id="cfg">${config}</script><script nonce="${nonce}">${SCRIPT}</script></body></html>`;
}
