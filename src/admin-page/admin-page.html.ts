/**
 * The Clara team's orders page: sign in, see confirmed orders and what happened to them (shipped, completed, refunded),
 * open one, and move it on (shipped, completed, refunded), one order at a time or several at once. Each change emails the
 * customer, and the app shows the new status. It only shows and calls the existing /admin/orders API, which lets nobody
 * in without the admin role; this page adds no access of its own. Orders that were never paid (waiting for payment, or
 * cancelled when the payment page expired) are not shown.
 *
 * Plain HTML and one inline script (no build step, no outside code). Every value from an order is put on the page as
 * text (textContent), never as HTML, so nothing a customer typed can run. Store links and product photos must be https.
 *
 * Layout: one spacing scale (4, 8, 12, 16, 24, 32 px), one type scale (12, 13, 14, 15, 18, 22, 28 px), the brand serif
 * only for headings, and the same 12-16px rounded white cards on the blush page as the app.
 *
 * The Activity tab (activity-view.ts) sits next to the orders and uses the same sign-in and helpers.
 */
import { ACTIVITY_SCRIPT, ACTIVITY_STYLE, activityBody } from './activity-view.js';

const STYLE = `
:root{--page:#FBF5F3;--card:#FFFFFF;--line:#EFE3E0;--line-strong:#E3D3CF;--text:#241A1D;--muted:#7A6B70;--faint:#A89A9E;
--brand:#9C6470;--brand-dark:#7F4E5A;--brand-soft:#F6ECEA;--navy:#121E33;--danger:#C0362F;--ok:#2E6B3A;
--serif:Georgia,'Times New Roman',serif;--sans:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif}
*{box-sizing:border-box}
html,body{margin:0}
body{font-family:var(--sans);background:var(--page);color:var(--text);font-size:14px;line-height:1.5;-webkit-font-smoothing:antialiased}
button,input,select,textarea{font:inherit;color:inherit}
a{color:var(--brand)}

/* Header */
header{position:sticky;top:0;z-index:5;background:var(--card);border-bottom:1px solid var(--line)}
.bar{max-width:1200px;margin:0 auto;height:64px;padding:0 24px;display:flex;align-items:center;gap:16px}
.brand{display:flex;align-items:center;gap:16px;flex:1;min-width:0}
.brand img{height:36px;width:auto;display:block}
.brand span{padding-left:16px;border-left:1px solid var(--line);font-family:var(--serif);font-size:18px;color:var(--navy);white-space:nowrap}
.who{font-size:13px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:240px}

main{max-width:1200px;margin:0 auto;padding:32px 24px 120px}

/* Buttons and fields */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:40px;padding:0 18px;border-radius:20px;border:1px solid var(--brand);background:var(--brand);color:#fff;font-size:14px;font-weight:600;cursor:pointer;white-space:nowrap}
.btn:hover{background:var(--brand-dark);border-color:var(--brand-dark)}
.btn.ghost{background:var(--card);color:var(--brand)}
.btn.ghost:hover{background:var(--brand-soft)}
.btn.small{height:34px;padding:0 14px;font-size:13px}
.btn.link{height:auto;padding:0;border:0;background:none;color:var(--brand);font-weight:500}
.btn.link:hover{text-decoration:underline;background:none}
.btn:disabled{opacity:.5;cursor:default}
label{display:block;font-size:13px;font-weight:500;color:var(--muted);margin:16px 0 6px}
input,select,textarea{width:100%;height:42px;padding:0 12px;border:1px solid var(--line-strong);border-radius:10px;background:var(--card);outline:none}
input:focus,select:focus,textarea:focus{border-color:var(--brand);box-shadow:0 0 0 3px var(--brand-soft)}
textarea{height:80px;padding:10px 12px;resize:vertical}
.error{color:var(--danger);font-size:13px;min-height:18px;margin-top:8px}
.muted{color:var(--muted)}
.small{font-size:13px}

/* Cards */
.card{background:var(--card);border:1px solid var(--line);border-radius:16px}
.pad{padding:24px}
.title{font-family:var(--serif);font-weight:400;color:var(--navy);margin:0}
h1.title{font-size:28px;line-height:1.2}
h2.title{font-size:22px;line-height:1.25}
.label{font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:0 0 12px}

/* Sign in */
.signin{max-width:400px;margin:56px auto 0;padding:32px;text-align:left}
.signin img{height:56px;display:block;margin:0 0 24px}
.signin p{margin:8px 0 8px;color:var(--muted)}
.signin .btn{width:100%;margin-top:16px}

/* Page head */
.head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:24px}
.head p{margin:6px 0 0;color:var(--muted)}
.stockhead{margin-top:40px}
.prod{display:flex;align-items:center;gap:12px}

/* Status cards (also the filters) */
.stats{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-bottom:24px}
.stat{text-align:left;padding:16px;border-radius:14px;border:1px solid var(--line);background:var(--card);cursor:pointer;transition:border-color .15s,box-shadow .15s}
.stat:hover{border-color:var(--line-strong)}
.stat .n{display:block;font-size:26px;line-height:1.1;font-weight:600;color:var(--navy);font-variant-numeric:tabular-nums}
.stat .t{display:flex;align-items:center;gap:8px;margin-top:6px;font-size:13px;color:var(--muted)}
.stat .dot{width:8px;height:8px;border-radius:4px;background:var(--faint)}
.stat.on{border-color:var(--brand);box-shadow:0 0 0 3px var(--brand-soft)}
.dot.paid{background:#D99A2B}.dot.shipped{background:#3C7BC0}.dot.delivered{background:#3E8A4E}.dot.refunded{background:#9A9A9A}.dot.all{background:var(--brand)}

/* Toolbar */
.toolbar{display:flex;align-items:center;gap:12px;padding:16px 20px;border-bottom:1px solid var(--line)}
.search{position:relative;flex:1;max-width:380px}
.search input{padding-left:38px;height:40px;border-radius:20px;background:var(--page);border-color:var(--line)}
.search svg{position:absolute;left:14px;top:12px;width:16px;height:16px;stroke:var(--faint)}
.count{margin-left:auto;font-size:13px;color:var(--muted)}

/* Orders table */
.tablewrap{overflow-x:auto}
table{width:100%;border-collapse:collapse}
th{font-size:12px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--muted);text-align:left;padding:12px 16px;border-bottom:1px solid var(--line);background:#FDFAF9;white-space:nowrap}
td{padding:14px 16px;border-bottom:1px solid var(--line);vertical-align:middle}
tbody tr:last-child td{border-bottom:0}
tr.row{cursor:pointer}
tr.row:hover td{background:#FCF7F6}
tr.row.sel td{background:var(--brand-soft)}
th.check,td.check{width:48px;padding-right:0}
.check input{width:18px;height:18px;margin:0;cursor:pointer;accent-color:var(--brand);vertical-align:middle}
.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.ord strong{display:block;font-size:14px;color:var(--navy)}
.sub{display:block;font-size:12.5px;color:var(--muted);margin-top:2px}
.cust{max-width:220px}
.cust strong{display:block;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.thumbs{display:flex;align-items:center;gap:10px}
.stack{display:flex}
.stack .th{margin-left:-10px;box-shadow:0 0 0 2px var(--card)}
.stack .th:first-child{margin-left:0}
.th{width:36px;height:36px;padding:2px;border-radius:8px;border:1px solid var(--line);background:#fff;object-fit:contain;flex:none;display:block}
.th.blank{background:var(--brand-soft)}
.arrow{width:28px;color:var(--faint);text-align:right}
.empty{padding:48px 16px;text-align:center;color:var(--muted)}
.more{padding:16px;text-align:center;border-top:1px solid var(--line)}

/* Status pills */
.pill{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 10px;border-radius:12px;font-size:12px;font-weight:600;white-space:nowrap;background:#F1ECEB;color:#5E5357}
.pill::before{content:'';width:6px;height:6px;border-radius:3px;background:currentColor;opacity:.8}
.pill.paid,.pill.ordered_from_store{background:#FFF1D9;color:#8A5600}
.pill.shipped{background:#E6F0FC;color:#1F5A99}
.pill.delivered{background:#E4F3E7;color:#2E6B3A}
.pill.refunded,.pill.cancelled{background:#EFEFEF;color:#666}
.pill.pending_payment{background:#F1F1F1;color:#666}

/* Floating bulk bar */
.bulk{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:6;display:flex;align-items:center;gap:12px;padding:10px 10px 10px 20px;border-radius:28px;background:var(--navy);color:#fff;box-shadow:0 12px 32px rgba(18,30,51,.25);max-width:calc(100% - 32px)}
.bulk strong{font-weight:600;white-space:nowrap}
.bulk select,.bulk input{height:36px;border-radius:18px;border:0;width:auto;padding:0 14px;background:#fff;color:var(--text)}
.bulk select{min-width:190px}.bulk input{width:220px}
.bulk .btn{height:36px}
.bulk .btn.ghost{background:transparent;color:#fff;border-color:rgba(255,255,255,.35)}
.bulk .btn.ghost:hover{background:rgba(255,255,255,.08)}
.notice{display:flex;gap:12px;align-items:flex-start;padding:14px 18px;border-radius:12px;margin-bottom:16px;font-size:14px;background:#E9F5EC;color:var(--ok);border:1px solid #CFE7D5}
.notice.bad{background:#FDECEA;color:var(--danger);border-color:#F6CFCB}
.notice ul{margin:6px 0 0;padding-left:18px;color:var(--danger)}
.notice .x{margin-left:auto}

/* Order detail */
.back{margin-bottom:16px}
.detailHead{display:flex;align-items:flex-start;justify-content:space-between;gap:24px;padding:24px;margin-bottom:16px}
.detailHead .meta{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:10px;color:var(--muted);font-size:13px}
.layout{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:16px;align-items:start}
.col{display:flex;flex-direction:column;gap:16px}
.line{display:flex;gap:16px;padding:16px 0;border-bottom:1px solid var(--line)}
.line:first-of-type{padding-top:0}
.line:last-of-type{border-bottom:0}
.line .th{width:64px;height:64px;padding:4px;border-radius:12px}
.line .info{flex:1;min-width:0}
.line .name{font-weight:600;color:var(--navy)}
.line .brandname{font-size:12.5px;color:var(--muted)}
.line .store{font-size:12.5px;color:var(--muted);margin-top:6px}
.line .price{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.totals{margin-top:8px;padding-top:16px;border-top:1px solid var(--line)}
.totals div{display:flex;justify-content:space-between;padding:4px 0;color:var(--muted);font-variant-numeric:tabular-nums}
.totals div.big{color:var(--navy);font-weight:600;font-size:15px;padding-top:8px}
dl{display:grid;grid-template-columns:96px minmax(0,1fr);gap:10px 12px;margin:0}
dt{color:var(--muted);font-size:13px}
dd{margin:0;overflow-wrap:anywhere}
.timeline{list-style:none;margin:0;padding:0}
.timeline li{position:relative;padding:0 0 16px 22px}
.timeline li:last-child{padding-bottom:0}
.timeline li::before{content:'';position:absolute;left:4px;top:6px;width:8px;height:8px;border-radius:4px;background:var(--brand)}
.timeline li::after{content:'';position:absolute;left:7px;top:18px;bottom:2px;width:2px;background:var(--line)}
.timeline li:last-child::after{display:none}
.timeline strong{display:block;font-weight:600;color:var(--navy)}
.emails li{display:flex;align-items:flex-start;gap:12px;padding:12px 0;border-bottom:1px solid var(--line);list-style:none}
.emails{margin:0;padding:0}
.emails li:first-child{padding-top:0}.emails li:last-child{border-bottom:0;padding-bottom:0}
.emails .what{flex:1;min-width:0}
.tag{display:inline-block;padding:1px 8px;border-radius:10px;font-size:11.5px;font-weight:600;background:#E4F3E7;color:var(--ok)}
.tag.failed{background:#FDECEA;color:var(--danger)}.tag.skipped,.tag.sending{background:#F1F1F1;color:#666}
.changeForm{margin-top:16px;padding-top:16px;border-top:1px solid var(--line)}
.changeForm:empty{display:none}
.changeForm .actions{display:flex;gap:8px;margin-top:16px}
.only-sm{display:none}
[hidden]{display:none!important}

@media (max-width:980px){.stats{grid-template-columns:repeat(3,minmax(0,1fr))}.layout{grid-template-columns:1fr}.hide-md{display:none}}
@media (max-width:640px){
.bar{padding:0 16px;height:56px}.brand img{height:30px}.brand span{display:none}.who{display:none}
main{padding:24px 16px 120px}.head{flex-direction:column;align-items:flex-start}
.stats{display:flex;overflow-x:auto;gap:8px;margin:0 -16px 20px;padding:0 16px 4px;scrollbar-width:none}.stats::-webkit-scrollbar{display:none}
.stat{flex:none;min-width:120px;padding:12px 14px}.stat .n{font-size:20px}
.only-sm{display:block}.cust{max-width:150px}.cust .sub{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.toolbar{flex-wrap:wrap}.search{max-width:none;flex-basis:100%}.count{margin-left:0}
.hide-sm{display:none}th,td{padding:12px 8px}th.check,td.check{width:36px}.cust .sub{display:none}.pill{padding:0 8px}
.detailHead{flex-direction:column}
.bulk{left:16px;right:16px;transform:none;flex-wrap:wrap;border-radius:18px;padding:12px}
.bulk strong{flex-basis:100%;padding-left:4px}.bulk select,.bulk input{flex:1;min-width:0}
}
`;

const SEARCH_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';

const BODY = `
<header><div class="bar">
  <div class="brand"><img src="/api/v1/brand/logo.png" alt="Clara Skin AI"><nav class="tabs" id="tabs" aria-label="Team pages" hidden><a href="#" id="tabOrders">Orders</a><a href="#activity" id="tabActivity">Activity</a></nav></div>
  <span class="who" id="who"></span><button class="btn ghost small" id="signout" hidden>Sign out</button>
</div></header>
<main>
  <section class="card signin" id="signin" hidden>
    <img src="/api/v1/brand/logo.png" alt="Clara Skin AI">
    <h1 class="title">Team sign-in</h1>
    <p>Sign in with your Clara account. Only accounts on the Clara team can open this page.</p>
    <form id="signinForm" novalidate>
      <label for="email">Email</label><input id="email" type="email" autocomplete="username" required>
      <label for="password">Password</label><input id="password" type="password" autocomplete="current-password" required>
      <div class="error" id="signinError" role="alert"></div>
      <button class="btn" type="submit" id="signinBtn">Sign in</button>
    </form>
  </section>

  <section id="listView" hidden>
    <div class="head">
      <div><h1 class="title">Orders</h1><p>Confirm, ship and complete customer orders. Customers are emailed at every step.</p></div>
      <button class="btn ghost small" id="reload">Refresh</button>
    </div>
    <div class="stats" id="stats"></div>
    <div id="notice"></div>
    <div class="card">
      <div class="toolbar">
        <div class="search">${SEARCH_ICON}<input id="search" type="search" placeholder="Search by order number, customer or email" aria-label="Search orders"></div>
        <span class="count" id="count"></span>
      </div>
      <div class="tablewrap"><table>
        <thead><tr>
          <th class="check"><input type="checkbox" id="selectAll" aria-label="Select all orders shown"></th>
          <th>Order</th><th>Customer</th><th class="hide-sm">Items</th><th class="hide-md">Delivery</th><th class="num hide-sm">Total</th><th>Status</th><th class="arrow hide-sm"></th>
        </tr></thead>
        <tbody id="rows"></tbody>
      </table></div>
      <div class="empty" id="empty" hidden></div>
      <div class="more" id="moreBox" hidden><button class="btn ghost small" id="more">Show older orders</button></div>
    </div>
    <div class="head stockhead">
      <div><h2 class="title">Out of stock</h2><p>Products no store has in stock. Customers can only add these to their wishlist; most-wished first.</p></div>
    </div>
    <div class="card">
      <div class="toolbar"><span class="count" id="stockCount"></span></div>
      <div class="tablewrap"><table>
        <thead><tr><th>Product</th><th class="hide-sm">Store</th><th class="hide-md">Last checked</th><th class="num">Wishlists</th></tr></thead>
        <tbody id="stockRows"></tbody>
      </table></div>
      <div class="empty" id="stockEmpty" hidden>Everything is in stock.</div>
    </div>
  </section>

${activityBody(SEARCH_ICON)}
  <section id="detailView" hidden>
    <button class="btn link back" id="back">&larr; All orders</button>
    <div id="detail"></div>
  </section>

  <div class="error" id="pageError" role="alert"></div>
</main>

<div class="bulk" id="bulk" hidden role="region" aria-label="Change selected orders">
  <strong id="bulkCount"></strong>
  <select id="bulkStatus" aria-label="Change selected orders to"><option value="">Change status to...</option><option value="shipped">Shipped</option><option value="delivered">Completed</option><option value="paid">Back to Confirmed</option><option value="refunded">Refunded</option></select>
  <input id="bulkNote" placeholder="Reason for the refund" hidden>
  <button class="btn small" id="bulkApply">Apply</button>
  <button class="btn ghost small" id="bulkClear">Clear</button>
</div>`;

/* The client script. Written without backticks or template placeholders so it can sit inside this file's template. */
const SCRIPT = `
var cfg=JSON.parse(document.getElementById('cfg').textContent);
var API='/api/v1';
var STATUS={pending_payment:'Awaiting payment',paid:'Confirmed',ordered_from_store:'Confirmed',shipped:'Shipped',delivered:'Completed',cancelled:'Cancelled',refunded:'Refunded'};
var ACTION={paid:'Move back to Confirmed',shipped:'Mark shipped',delivered:'Mark completed',refunded:'Mark refunded'};
var ORDER_OF={paid:1,ordered_from_store:1,shipped:2,delivered:3,refunded:4};
var TABS=[['paid','Confirmed','To ship'],['shipped','Shipped','On the way'],['delivered','Completed','Delivered'],['refunded','Refunded','Money returned'],['','All orders','Everything']];
var DELIVERY={standard:'Standard',express:'Express',next_day:'Next day',intl_standard:'International standard',intl_fast:'International fast'};
var EMAIL={paid:'Order confirmed',preparing:'Being prepared',shipped:'Shipped',delivered:'Completed',refunded:'Refunded',cancelled:'Cancelled',team_paid:'Team: new order'};
var state={tab:'paid',next:null,selected:{},orders:[],counts:{}};
function $(id){return document.getElementById(id);}
function el(tag,props,kids){var n=document.createElement(tag);if(props){for(var k in props){if(k==='text')n.textContent=props[k];else if(k==='cls')n.className=props[k];else if(k==='on')n.addEventListener('click',props[k]);else n.setAttribute(k,props[k]);}}
(kids||[]).forEach(function(c){if(c!=null&&c!=='')n.appendChild(typeof c==='string'?document.createTextNode(c):c);});return n;}
function money(v,cur){if(v==null)return '-';return cur==='USD'||!cur?'$'+v:v+' '+cur;}
function day(v){if(!v)return '-';return new Date(v).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});}
function when(v){if(!v)return '-';var d=new Date(v);return d.toLocaleDateString(undefined,{day:'numeric',month:'short'})+', '+d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});}
function pill(s){return el('span',{cls:'pill '+s,text:STATUS[s]||s});}
function httpsUrl(u){return !!u&&/^https:\\/\\/[^\\s"'<>]+$/.test(u);}
/* A small copy from the stores' image servers: a 64px thumbnail must not download a 4000px packshot. */
function small(u){try{var x=new URL(u);if(x.hostname==='cdn.shopify.com')x.searchParams.set('width','160');if(x.hostname.indexOf('scene7.com')>=0){x.searchParams.set('wid','160');x.searchParams.set('hei','160');}return x.toString();}catch(e){return u;}}
function thumb(i,cls){return httpsUrl(i.image_url)?el('img',{cls:'th'+(cls?' '+cls:''),src:small(i.image_url),alt:'',loading:'lazy',referrerpolicy:'no-referrer'}):el('span',{cls:'th blank'+(cls?' '+cls:'')});}
function show(view){['signin','listView','detailView','activityView','customerView'].forEach(function(v){$(v).hidden=v!==view;});$('tabs').hidden=view==='signin';
var activity=view==='activityView'||view==='customerView';$('tabOrders').className=activity?'':'on';$('tabActivity').className=activity?'on':'';document.title=activity?'Clara activity':'Clara orders';$('signout').hidden=view==='signin';$('pageError').textContent='';if(view!=='listView')$('bulk').hidden=true;else syncBulk();}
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
if(r.status===403){signedOut('This account is not on the Clara team, so it cannot open this page.');throw new Error('forbidden');}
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
$('reload').addEventListener('click',function(){load(false);counts();});
$('search').addEventListener('input',function(){paint();});
window.addEventListener('hashchange',route);

/* Status cards: how many orders are in each state (from the newest 100), and the filter. */
function stats(){var box=$('stats');box.textContent='';TABS.forEach(function(t){var n=state.counts[t[0]||'all'];
box.appendChild(el('button',{cls:'stat'+(state.tab===t[0]?' on':''),type:'button',on:function(){state.tab=t[0];state.selected={};notice(null);stats();load(false);}},[
el('span',{cls:'n',text:n==null?'-':String(n)}),el('span',{cls:'t'},[el('span',{cls:'dot '+(t[0]||'all')}),el('span',{},[t[1],el('span',{cls:'hide-sm',text:' · '+t[2]})])])]));});}
function counts(){return api('/admin/orders?limit=100').then(function(d){var c={all:0};d.items.forEach(function(o){if(o.status==='pending_payment'||o.status==='cancelled')return;var s=o.status==='ordered_from_store'?'paid':o.status;c[s]=(c[s]||0)+1;c.all++;});
state.counts=c;stats();}).catch(function(){});}

function matches(o,q){if(!q)return true;q=q.toLowerCase();return ('#'+o.number+' '+o.number+' '+o.full_name+' '+o.email+' '+o.shipping_address).toLowerCase().indexOf(q)>=0;}
function paint(){var rows=$('rows');rows.textContent='';var q=$('search').value.trim();var list=state.orders.filter(function(o){return matches(o,q);});
list.forEach(function(o){var box=el('input',{type:'checkbox',cls:'pick','aria-label':'Select order #'+o.number});box.checked=!!state.selected[o.id];
var tr;box.addEventListener('click',function(e){e.stopPropagation();});box.addEventListener('change',function(){if(box.checked)state.selected[o.id]=o;else delete state.selected[o.id];tr.className='row'+(box.checked?' sel':'');syncBulk();});
var pickCell=el('td',{cls:'check'},[box]);pickCell.addEventListener('click',function(e){e.stopPropagation();});
var count=o.items.reduce(function(n,i){return n+i.quantity;},0);
tr=el('tr',{cls:'row'+(state.selected[o.id]?' sel':''),on:function(){location.hash='#order='+o.id;}},[pickCell,
el('td',{cls:'ord'},[el('strong',{text:'#'+o.number}),el('span',{cls:'sub',text:day(o.paid_at||o.created_at)}),el('span',{cls:'sub only-sm',text:money(o.total_amount,o.currency_code)})]),
el('td',{cls:'cust'},[el('strong',{text:o.full_name}),el('span',{cls:'sub',text:o.email})]),
el('td',{cls:'hide-sm'},[el('div',{cls:'thumbs'},[el('div',{cls:'stack'},o.items.slice(0,3).map(function(i){return thumb(i);})),el('span',{cls:'small muted',text:count+(count===1?' item':' items')})])]),
el('td',{cls:'hide-md'},[el('span',{text:DELIVERY[o.shipping_option]||o.shipping_option}),el('span',{cls:'sub',text:o.shipping_batch||(o.shipping_country||'US')})]),
el('td',{cls:'num hide-sm',text:money(o.total_amount,o.currency_code)}),el('td',{},[pill(o.status)]),el('td',{cls:'arrow hide-sm',text:'\\u203A'})]);rows.appendChild(tr);});
$('count').textContent=list.length+(list.length===1?' order':' orders')+(q?' found':'');
$('empty').hidden=list.length>0;$('empty').textContent=q?'No orders match \\u201C'+q+'\\u201D.':(state.tab?'No '+(STATUS[state.tab]||'').toLowerCase()+' orders right now.':'No orders yet.');
syncBulk();}
function load(more){var q='?limit=50'+(state.tab?'&status='+state.tab:'')+(more&&state.next?'&before='+encodeURIComponent(state.next):'');
return api('/admin/orders'+q).then(function(d){var got=d.items.filter(function(o){return o.status!=='pending_payment'&&o.status!=='cancelled';});
state.orders=more?state.orders.concat(got):got;state.next=d.next_before;$('moreBox').hidden=!d.next_before;paint();}).catch(fail);}

/* Bulk changes */
function selectedIds(){return Object.keys(state.selected);}
function shownOrders(){var q=$('search').value.trim();return state.orders.filter(function(o){return matches(o,q);});}
function syncBulk(){var n=selectedIds().length;$('bulk').hidden=n===0||$('listView').hidden;$('bulkCount').textContent=n+(n===1?' order selected':' orders selected');
var shown=shownOrders(),all=$('selectAll');all.checked=shown.length>0&&shown.every(function(o){return state.selected[o.id];});all.indeterminate=!all.checked&&shown.some(function(o){return state.selected[o.id];});}
$('selectAll').addEventListener('change',function(){var on=this.checked;shownOrders().forEach(function(o){if(on)state.selected[o.id]=o;else delete state.selected[o.id];});paint();});
$('bulkStatus').addEventListener('change',function(){$('bulkNote').hidden=this.value!=='refunded';});
$('bulkClear').addEventListener('click',function(){state.selected={};paint();});
function notice(kind,text,list){var box=$('notice');box.textContent='';if(!kind)return;
box.appendChild(el('div',{cls:'notice'+(kind==='bad'?' bad':''),role:'status'},[el('div',{},[el('strong',{text:text}),list&&list.length?el('ul',{},list.map(function(t){return el('li',{text:t});})):null]),
el('button',{cls:'btn link x',type:'button',text:'Dismiss',on:function(){notice(null);}})]));}
$('bulkApply').addEventListener('click',function(){var ids=selectedIds(),to=$('bulkStatus').value,note=$('bulkNote').value.trim();
if(!to){notice('bad','Choose the status to change the selected orders to.');return;}
if(to==='refunded'&&!note){notice('bad','Add the reason for the refunds. Refund each payment in Stripe first.');return;}
var label=$('bulkStatus').options[$('bulkStatus').selectedIndex].text;
if(!window.confirm('Change '+ids.length+(ids.length===1?' order':' orders')+' to '+label+'?\\n\\nEach customer gets an email, and the app shows the new status.'))return;
var btn=$('bulkApply');btn.disabled=true;btn.textContent='Updating...';
api('/admin/orders/bulk-status',{method:'POST',body:note?{ids:ids,status:to,note:note}:{ids:ids,status:to}}).then(function(d){
var failed=d.results.filter(function(r){return !r.ok;});
notice(failed.length?'bad':'ok',d.changed+(d.changed===1?' order':' orders')+' changed to '+label+'. '+(d.changed?'Customers have been emailed.':'')+(failed.length?' '+failed.length+' could not change:':''),
failed.map(function(r){return '#'+(r.number||r.id)+': '+r.error;}));
state.selected={};$('bulkStatus').value='';$('bulkNote').value='';$('bulkNote').hidden=true;load(false);counts();}).catch(fail)
.then(function(){btn.disabled=false;btn.textContent='Apply';});});

/* One order */
function card(title,kids,extra){return el('div',{cls:'card pad'+(extra?' '+extra:'')},[el('h3',{cls:'label',text:title})].concat(kids));}
function openForm(o,to){var box=$('form');box.textContent='';var note;var back=ORDER_OF[to]<ORDER_OF[o.status];
var kids=[el('strong',{text:back&&to==='shipped'?'Move back to Shipped':ACTION[to]})];
if(to==='shipped'){kids.push(el('p',{cls:'small muted',text:back?'Use this if the order was marked completed by mistake. The customer gets an email that it is on its way.':'The customer gets an email that the order is on its way, and the app shows it as shipped.'}));}
if(to==='paid'){kids.push(el('p',{cls:'small muted',text:'Use this if the order was marked shipped or completed by mistake. The customer gets an email that it is being prepared.'}));note=el('textarea',{placeholder:'Why (optional)'});kids.push(el('label',{text:'Reason'}),note);}
if(to==='refunded'){kids.push(el('p',{cls:'small muted',text:'Refund the payment in Stripe first. This records it and emails the customer.'}));note=el('textarea',{placeholder:'Why it was refunded'});kids.push(el('label',{text:'Reason'}),note);}
if(to==='delivered'){kids.push(el('p',{cls:'small muted',text:'Use this once the order has been delivered. The customer gets a delivered email, and the app shows it as delivered.'}));}
var err=el('div',{cls:'error'});var go=el('button',{cls:'btn small',type:'button',text:'Confirm'});
go.addEventListener('click',function(){var body={status:to};if(note&&note.value.trim())body.note=note.value.trim();
if(to==='refunded'&&!body.note){err.textContent='Add a short reason.';return;}
go.disabled=true;err.textContent='';api('/admin/orders/'+o.id+'/status',{method:'POST',body:body}).then(function(d){render(d);counts();}).catch(function(e){err.textContent=e.message;go.disabled=false;});});
kids.push(err,el('div',{cls:'actions'},[go,el('button',{cls:'btn ghost small',type:'button',text:'Cancel',on:function(){box.textContent='';$('statusPick').value='';}})]));
kids.forEach(function(k){box.appendChild(k);});}

function render(o){var box=$('detail');box.textContent='';
var steps=o.next_statuses.filter(function(s){return ACTION[s];}).sort(function(a,b){return ORDER_OF[a]-ORDER_OF[b];});
var head=el('div',{cls:'card detailHead'},[el('div',{},[el('h1',{cls:'title',text:'Order #'+o.number}),
el('div',{cls:'meta'},[pill(o.status),el('span',{text:'Placed '+when(o.created_at)}),o.paid_at?el('span',{text:'Paid '+when(o.paid_at)}):null,o.shipping_batch?el('span',{text:'Batch '+o.shipping_batch}):null])]),
el('div',{cls:'num'},[el('div',{cls:'small muted',text:'Total paid'}),el('div',{cls:'title',style:'font-size:24px',text:money(o.total_amount,o.currency_code)})])]);
var lines=o.items.map(function(i){var store=[i.retailer_name,i.retailer_item_id?'item '+i.retailer_item_id:null].filter(Boolean).join(' · ')||'Store not recorded';
return el('div',{cls:'line'},[thumb(i),el('div',{cls:'info'},[el('div',{cls:'brandname',text:i.brand}),el('div',{cls:'name',text:i.name}),
el('div',{cls:'store',text:store+' · store price '+(i.store_unit_amount?money(i.store_unit_amount,o.currency_code)+' each':'unknown')}),
httpsUrl(i.retailer_url)&&/^https:\\/\\/[^\\s"'<>]+$/.test(i.retailer_url)?el('a',{cls:'small',href:i.retailer_url,target:'_blank',rel:'noopener noreferrer',text:'Open in store \\u2197'}):null]),
el('div',{cls:'price'},[el('div',{text:money(i.line_amount,o.currency_code)}),el('div',{cls:'small muted',text:'Qty '+i.quantity})])]);});
var totals=el('div',{cls:'totals'},[el('div',{},[el('span',{text:'Items'}),el('span',{text:money(o.subtotal_amount,o.currency_code)})]),
el('div',{},[el('span',{text:'Delivery · '+(DELIVERY[o.shipping_option]||o.shipping_option)}),el('span',{text:Number(o.shipping_amount)===0?'Free':money(o.shipping_amount,o.currency_code)})]),
el('div',{},[el('span',{text:'Store cost'}),el('span',{text:money(o.store_cost_total,o.currency_code)})]),
el('div',{},[el('span',{text:'Margin on items'}),el('span',{text:money(o.items_margin,o.currency_code)})]),
el('div',{cls:'big'},[el('span',{text:'Total paid'}),el('span',{text:money(o.total_amount,o.currency_code)})])]);
var items=card('Items',lines.concat([totals]));
var pick=el('select',{id:'statusPick','aria-label':'Change status to'},[el('option',{value:'',text:'Choose a status'})].concat(steps.map(function(s){return el('option',{value:s,text:(STATUS[s]||s)+(ORDER_OF[s]<ORDER_OF[o.status]?' (move back)':'')});})));
pick.addEventListener('change',function(){if(pick.value)openForm(o,pick.value);else $('form').textContent='';});
var status=card('Status',[el('div',{},[pill(o.status)]),steps.length?el('div',{},[el('label',{'for':'statusPick',text:'Change status to'}),pick]):el('p',{cls:'small muted',text:'Nothing more to do for this order.'}),el('div',{cls:'changeForm',id:'form'})]);
var customer=card('Customer',[el('dl',{},[el('dt',{text:'Name'}),el('dd',{text:o.full_name}),el('dt',{text:'Email'}),el('dd',{text:o.email}),el('dt',{text:'Phone'}),el('dd',{text:o.phone}),
el('dt',{text:'Ship to'}),el('dd',{text:o.shipping_address}),el('dt',{text:'Country'}),el('dd',{text:o.shipping_country||'US'}),el('dt',{text:'Note'}),el('dd',{text:o.delivery_note||'-'})])]);
var history=card('History',[o.history.length?el('ul',{cls:'timeline'},o.history.slice().reverse().map(function(h){
return el('li',{},[el('strong',{text:STATUS[h.to_status]||h.to_status}),el('span',{cls:'small muted',text:when(h.at)+(h.by?' · '+h.by:'')}),h.note?el('div',{cls:'small',text:h.note}):null]);})):el('p',{cls:'small muted',text:'No changes yet.'})]);
var emails=card('Customer emails',[o.emails.length?el('ul',{cls:'emails'},o.emails.map(function(m){
var again=m.kind!=='team_paid'?el('button',{cls:'btn link small',type:'button',text:'Send again',on:function(){this.disabled=true;api('/admin/orders/'+o.id+'/emails/'+m.kind,{method:'POST'}).then(render).catch(fail);}}):null;
return el('li',{},[el('div',{cls:'what'},[el('strong',{text:EMAIL[m.kind]||m.kind}),' ',el('span',{cls:'tag '+m.status,text:m.status}),el('div',{cls:'small muted',text:'To '+m.to+' · '+when(m.at)}),m.error?el('div',{cls:'small',style:'color:#C0362F',text:m.error}):null]),again]);})):el('p',{cls:'small muted',text:'No emails yet.'})]);
box.appendChild(head);box.appendChild(el('div',{cls:'layout'},[el('div',{cls:'col'},[items,history]),el('div',{cls:'col'},[status,customer,emails])]));}

/* Inventory: products out of stock at every store (customers can only wishlist them). */
function loadStock(){return api('/admin/inventory/out-of-stock').then(function(d){var rows=$('stockRows');rows.textContent='';
d.items.forEach(function(p){var store=p.retailer_name||'-';
var link=httpsUrl(p.retailer_url)?el('a',{href:p.retailer_url,target:'_blank',rel:'noopener noreferrer',text:store}):store;
rows.appendChild(el('tr',{},[el('td',{},[el('div',{cls:'prod'},[thumb(p),el('div',{},[el('strong',{text:p.name}),el('div',{cls:'muted',text:p.brand})])])]),
el('td',{cls:'hide-sm'},[link]),el('td',{cls:'hide-md',text:when(p.checked_at)}),el('td',{cls:'num',text:String(p.wishlisted)})]));});
$('stockCount').textContent=d.items.length+(d.items.length===1?' product':' products');$('stockEmpty').hidden=d.items.length>0;}).catch(fail);}

${ACTIVITY_SCRIPT}
function route(){var m=/^#order=([0-9a-f-]{36})$/.exec(location.hash),c=/^#person=((?:user|phone)\\/[0-9a-f-]{36})$/.exec(location.hash);
if(!session()){signedOut('');return;}
if(c){show('customerView');$('customer').textContent='Loading...';api('/admin/activity/people/'+c[1]).then(drawCustomer).catch(function(e){$('customer').textContent='';fail(e);});return;}
if(location.hash==='#activity'){show('activityView');loadActivity();loadCustomers(false);return;}
if(m){show('detailView');$('detail').textContent='Loading...';api('/admin/orders/'+m[1]).then(render).catch(function(e){$('detail').textContent='';fail(e);});}
else{show('listView');stats();load(false);counts();loadStock();}}
function start(){var s=session();$('who').textContent=s?s.email:'';route();}
start();
`;

export function adminPage(nonce: string, supabaseUrl: string, publishableKey: string): string {
  // The settings go in as JSON data (not script), with "<" escaped so no value can close the tag.
  const config = JSON.stringify({ supabaseUrl, key: publishableKey }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex, nofollow"><title>Clara orders</title><style>${STYLE}${ACTIVITY_STYLE}</style></head>
<body>${BODY}<script type="application/json" id="cfg">${config}</script><script nonce="${nonce}">${SCRIPT}</script></body></html>`;
}
