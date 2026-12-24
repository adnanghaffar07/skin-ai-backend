/**
 * The Activity part of the team page: numbers for a period, the paths to sign-up and to a paid order, products, screens,
 * and one customer's timeline. It shows what /admin/activity returns, and shares the helpers (el, api, $, money) and
 * the look of the orders page (admin-page.html.ts). Values go on the page as text only, never as HTML.
 */

export const ACTIVITY_STYLE = `
nav.tabs{display:flex;gap:4px;padding-left:16px;border-left:1px solid var(--line)}
nav.tabs a{padding:8px 14px;border-radius:18px;font-weight:600;color:var(--muted);text-decoration:none}
nav.tabs a:hover{background:var(--brand-soft)}
nav.tabs a.on{background:var(--brand-soft);color:var(--brand-dark)}
.filters{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:16px}
.filters .chip{height:36px;padding:0 14px;border-radius:18px;border:1px solid var(--line-strong);background:var(--card);font-size:13px;font-weight:600;cursor:pointer}
.filters .chip.on{background:var(--brand);border-color:var(--brand);color:#fff}
.filters input[type=date]{width:150px;height:36px;font-size:13px}
.filters select{width:auto;height:36px;font-size:13px}
.filters label{display:flex;align-items:center;gap:8px;margin:0 0 0 auto;cursor:pointer}
.filters label input{width:16px;height:16px;accent-color:var(--brand)}
.kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:16px}
.kpi{padding:16px}
.kpi .t{font-size:13px;color:var(--muted)}
.kpi .n{font-size:28px;line-height:1.2;font-weight:600;color:var(--navy)}
.kpi .d{font-size:12.5px;color:var(--muted);margin-top:4px}
.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-bottom:16px;align-items:start}
.block{margin-bottom:16px}
.block>.top{padding:20px 24px 12px}
.block h2,.two h2{font-size:18px}
.cap{margin:4px 0 0;font-size:13px;color:var(--muted)}
.plot{position:relative;margin-top:20px;padding-left:44px}
.plot .area{position:relative;height:150px;border-bottom:1px solid var(--line-strong)}
.plot .grid{position:absolute;left:0;right:0;border-top:1px solid var(--line)}
.plot .tick{position:absolute;left:-44px;width:36px;text-align:right;transform:translateY(-50%);font-size:11.5px;color:var(--muted)}
.plot .bars{position:absolute;inset:0;display:flex;justify-content:center;gap:2px}
.plot .slot{flex:1;max-width:32px;min-width:0;display:flex;align-items:flex-end;justify-content:center;outline:none}
.plot .slot i{display:block;width:100%;max-width:24px;background:var(--brand);border-radius:4px 4px 0 0}
.plot .slot:hover i,.plot .slot:focus i{background:var(--brand-dark)}
.plot .slot:hover,.plot .slot:focus{background:var(--brand-soft)}
.plot .ends{display:flex;justify-content:space-between;margin-top:6px;font-size:11.5px;color:var(--muted)}
.tip{position:absolute;top:-14px;transform:translateX(-50%);padding:6px 10px;border-radius:8px;background:var(--navy);color:#fff;font-size:12px;white-space:nowrap;pointer-events:none;z-index:2}
details.data{margin-top:12px;font-size:13px}
details.data summary{cursor:pointer;color:var(--brand)}
details.data .tablewrap{max-height:260px;overflow:auto;margin-top:8px}
details.data td,details.data th{padding:6px 10px}
.step{margin-top:14px}
.step .r{display:flex;justify-content:space-between;gap:12px;font-size:13.5px}
.step .r span:last-child{color:var(--muted);white-space:nowrap}
.step .track{height:10px;margin-top:6px;border-radius:4px;background:var(--brand-soft);overflow:hidden}
.step .track i{display:block;height:100%;background:var(--brand);border-radius:0 4px 4px 0}
.info{padding:12px 16px;margin-bottom:16px;border-radius:12px;background:var(--brand-soft);color:var(--brand-dark);font-size:13.5px}
.block table td:first-child,.block table th:first-child{padding-left:24px}
.block table td:last-child,.block table th:last-child{padding-right:24px}
.loading{opacity:.5}
@media (max-width:980px){.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.two{grid-template-columns:minmax(0,1fr)}}
@media (max-width:640px){nav.tabs{padding-left:0;border-left:0}nav.tabs a{padding:8px 10px}.brand{gap:8px}.filters label{margin-left:0;flex-basis:100%}.kpi .n{font-size:22px}
.block table td:first-child,.block table th:first-child{padding-left:16px}.block table td:last-child,.block table th:last-child{padding-right:16px}}
`;

export const activityBody = (searchIcon: string) => `
  <section id="activityView" hidden>
    <div class="head">
      <div><h1 class="title">Activity</h1><p id="actPeriod">What people do in Clara, and what they buy.</p></div>
      <button class="btn ghost small" id="actReload">Refresh</button>
    </div>
    <div class="filters" id="actFilters"></div>
    <div id="actBody"></div>
    <div class="card block">
      <div class="top"><h2 class="title">People</h2><p class="cap">Most recently active first, whatever the dates above. Guests are phones that never signed in. Open one to see what they did, or to leave a tester out of the numbers.</p></div>
      <div class="toolbar"><div class="search">${searchIcon}<input id="custSearch" type="search" placeholder="Search by name or email" aria-label="Search people"></div><select id="custKind" aria-label="Who to show" style="width:auto"><option value="">Everyone</option><option value="user">With an account</option><option value="phone">Guests</option></select><span class="count" id="custCount"></span></div>
      <div class="tablewrap"><table>
        <thead><tr><th>Person</th><th>Last active</th><th>Location</th><th class="hide-sm">Phone</th><th class="hide-md">First seen</th><th class="num hide-sm">In cart</th><th class="num">Orders</th><th class="num hide-sm">Spent</th></tr></thead>
        <tbody id="custRows"></tbody>
      </table></div>
      <div class="empty" id="custEmpty" hidden>Nobody found.</div>
      <div class="more" id="custMoreBox" hidden><button class="btn ghost small" id="custMore">Show more people</button></div>
    </div>
  </section>

  <section id="customerView" hidden>
    <button class="btn link back" id="custBack">&larr; Activity</button>
    <div id="customer"></div>
  </section>
`;

/* Written without backticks or template placeholders, like the orders script it is placed in. */
export const ACTIVITY_SCRIPT = `
/* Activity */
var EVENT={app_opened:'Opened the app',app_left:'Left the app',screen_viewed:'Viewed a screen',product_viewed:'Viewed a product',search_used:'Searched the shop',wishlist_added:'Added to wishlist',wishlist_removed:'Removed from wishlist',cart_added:'Added to cart',cart_removed:'Removed from cart',checkout_started:'Started checkout',payment_started:'Tapped to pay',payment_failed:'Payment did not go through',order_paid:'Paid for an order',
onboarding_started:'Opened the welcome screen',question_answered:'Answered a question',questionnaire_completed:'Finished the questionnaire',scan_consent:'Agreed to a face scan',scan_completed:'Tried a face scan',preview_viewed:'Saw their skin profile',registration_started:'Started signing up',registration_completed:'Signed up',guest_continued:'Continued as a guest',first_routine_saved:'Got their first routine',first_product_viewed:'Viewed a product for the first time',first_purchase:'Bought for the first time',first_diary_entry:'Wrote their first diary entry',
order_placed:'Placed an order',order_paid_confirmed:'Payment received',order_refunded:'Order refunded'};
var SCREEN={ScanResult:'Shop',ProductDetail:'Product page',CartHome:'Cart',PaymentSelect:'Payment method',ReviewOrder:'Review order',ProfileHome:'Profile',RoutineHome:'Routine',ProgressHome:'Progress',Question:'Questionnaire',Main:'Home'};
var DETAIL={ok:'worked',poor_photo:'photo was not clear',no_face:'no face found',failed:'failed',cancelled:'cancelled',declined:'card declined',test_card:'test card used',saved_card:'saved card',new_card:'new card',email:'email',google:'Google',apple:'Apple',needs_confirmation:'waiting for email confirmation',signed_in:'signed in'};
var act={days:30,from:'',to:'',team:false,country:'',platform:'',choices:[],next:null,run:0,custRun:0};
var countryNames=null;try{countryNames=new Intl.DisplayNames(undefined,{type:'region'});}catch(e){}
function n0(v){return Number(v||0).toLocaleString();}
function usd(v){return '$'+Number(v||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});}
function plural(n,one,many){return n0(n)+' '+(Number(n)===1?one:many);}
function localDay(d){var p=function(v){return (v<10?'0':'')+v;};return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());}
/* A plain date (no time) must not move to the day before in time zones west of London. */
function dayName(v){var p=v.split('-');return new Date(Number(p[0]),Number(p[1])-1,Number(p[2])).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});}
function screenName(v){return SCREEN[v]||String(v||'Unknown').replace(/([a-z])([A-Z])/g,'$1 $2');}
function countryName(v){if(!v)return 'Unknown';try{return countryNames?countryNames.of(v):v;}catch(e){return v;}}
var languageNames=null;try{languageNames=new Intl.DisplayNames(undefined,{type:'language'});}catch(e){}
function languageName(v){if(!v)return 'Unknown';try{return languageNames?languageNames.of(v):v;}catch(e){return v;}}
/* Phones report Android as a level number: 36 is Android 16. */
var ANDROID={26:'8',27:'8.1',28:'9',29:'10',30:'11',31:'12',32:'12L',33:'13',34:'14',35:'15',36:'16',37:'17'};
function systemName(p,v){return p==='android'?'Android '+(ANDROID[v]||'(level '+v+')'):p==='ios'?'iOS '+v:p==='web'?v||'Unknown':'Unknown';}
function placeName(c){return c.city?[c.city,c.country==='US'?c.region:null,c.country?countryName(c.country):null].filter(Boolean).join(', '):countryName(c.country);}
function duration(s){if(s==null)return '-';if(s<60)return s+' sec';var m=Math.floor(s/60);return m<60?m+' min '+(s%60)+' sec':Math.floor(m/60)+' h '+(m%60)+' min';}
function phoneName(v){return v==='ios'?'iPhone':v==='android'?'Android':v==='web'?'Website':'Unknown';}
function range(){if(act.days){var end=new Date(),start=new Date();start.setDate(start.getDate()-act.days+1);return{from:localDay(start),to:localDay(end)};}return{from:act.from,to:act.to};}
function filters(){var box=$('actFilters');box.textContent='';[[1,'Today'],[7,'7 days'],[30,'30 days'],[90,'90 days']].forEach(function(c){
box.appendChild(el('button',{cls:'chip'+(act.days===c[0]?' on':''),type:'button','aria-pressed':String(act.days===c[0]),text:c[1],on:function(){act.days=c[0];loadActivity();}}));});
var r=range();['from','to'].forEach(function(k){var i=el('input',{type:'date','aria-label':k==='from'?'First day':'Last day',max:localDay(new Date())});i.value=r[k];
i.addEventListener('change',function(){if(!i.value)return;var now=range();act.days=0;act.from=now.from;act.to=now.to;act[k]=i.value;if(act.from>act.to){if(k==='from')act.to=i.value;else act.from=i.value;}loadActivity();});
box.appendChild(i);if(k==='from')box.appendChild(el('span',{cls:'small muted',text:'to'}));});
var pick=function(label,key,options){var x=el('select',{'aria-label':label},options.map(function(o){return el('option',{value:o[0],text:o[1]});}));x.value=act[key];x.addEventListener('change',function(){act[key]=x.value;loadActivity();loadCustomers(false);});box.appendChild(x);};
var places=act.choices.slice();if(act.country&&places.indexOf(act.country)<0)places.push(act.country);
pick('Country','country',[['','All countries']].concat(places.map(function(c){return[c,countryName(c)];}).sort(function(a,b){return a[1].localeCompare(b[1]);})));
pick('Phone','platform',[['','Apps and website'],['ios','iPhone'],['android','Android'],['web','Website']]);
var t=el('input',{type:'checkbox'});t.checked=act.team;t.addEventListener('change',function(){act.team=t.checked;loadActivity();loadCustomers(false);});
box.appendChild(el('label',{},[t,'Count team and testers']));}
function table(heads,rows,empty){if(!rows.length)return el('div',{cls:'empty',text:empty||'Nothing in this period.'});
return el('div',{cls:'tablewrap'},[el('table',{},[el('thead',{},[el('tr',{},heads.map(function(h){return el('th',{cls:h[1]||'',text:h[0]});}))]),
el('tbody',{},rows.map(function(r){return el('tr',{},r.map(function(c,i){return el('td',{cls:heads[i][1]||''},[typeof c==='object'?c:String(c)]);}));}))])]);}
function block(title,cap,kids){return el('div',{cls:'card block'},[el('div',{cls:'top'},[el('h2',{cls:'title',text:title}),cap?el('p',{cls:'cap',text:cap}):null])].concat(kids));}
function kpi(label,value,detail){return el('div',{cls:'card kpi'},[el('div',{cls:'t',text:label}),el('div',{cls:'n',text:value}),el('div',{cls:'d',text:detail})]);}
/* A round top for the axis whose half is round too: 2, 4, 10, 20, 40, 100... */
function niceTop(v){var p=1;for(;;){if(v<=2*p)return 2*p;if(v<=4*p)return 4*p;if(v<=10*p)return 10*p;p*=10;}}
function chart(title,cap,daily,value,format){var top=niceTop(Math.max.apply(null,daily.map(value).concat([1])));
var tip=el('div',{cls:'tip',hidden:''});tip.hidden=true;var bars=el('div',{cls:'bars'});
daily.forEach(function(d){var v=value(d),text=dayName(d.day)+': '+format(v),bar=el('i');bar.style.height=(v/top*100)+'%';if(v>0)bar.style.minHeight='2px';
var slot=el('div',{cls:'slot',tabindex:'0',role:'img','aria-label':text},[bar]);
var on=function(){tip.textContent=text;tip.hidden=false;var half=tip.offsetWidth/2,w=bars.offsetWidth;tip.style.left=Math.max(half,Math.min(w-half,slot.offsetLeft+slot.offsetWidth/2))+'px';},off=function(){tip.hidden=true;};
slot.addEventListener('mouseenter',on);slot.addEventListener('focus',on);slot.addEventListener('mouseleave',off);slot.addEventListener('blur',off);bars.appendChild(slot);});
var area=el('div',{cls:'area'});[1,.5,0].forEach(function(s){if(s)area.appendChild(el('div',{cls:'grid',style:'top:'+(100-s*100)+'%'}));area.appendChild(el('div',{cls:'tick',style:'top:'+(100-s*100)+'%',text:n0(top*s)}));});
area.appendChild(bars);area.appendChild(tip);
return el('div',{cls:'card pad'},[el('h2',{cls:'title',text:title}),el('p',{cls:'cap',text:cap}),el('div',{cls:'plot'},[area,el('div',{cls:'ends'},[el('span',{text:dayName(daily[0].day)}),daily.length>1?el('span',{text:dayName(daily[daily.length-1].day)}):null])]),
el('details',{cls:'data'},[el('summary',{text:'Show as a table'}),table([['Day'],[title,'num']],daily.slice().reverse().map(function(d){return[dayName(d.day),format(value(d))];}))])]);}
function funnel(title,cap,steps,none){var kids=[el('h2',{cls:'title',text:title}),el('p',{cls:'cap',text:cap})];
if(!steps.some(function(s){return s.people>0;}))kids.push(el('p',{cls:'muted',text:none}));
else steps.forEach(function(s){var bar=el('i');bar.style.width=Math.min(100,s.percent||0)+'%';kids.push(el('div',{cls:'step'},[el('div',{cls:'r'},[el('span',{text:EVENT[s.name]||s.name}),el('span',{text:plural(s.people,'person','people')+(s.percent==null?'':' · '+s.percent+'%')})]),el('div',{cls:'track'},[bar])]));});
return el('div',{cls:'card pad'},kids);}
function share(title,rows,name,total){return el('div',{cls:'card block',style:'margin:0'},[el('div',{cls:'top'},[el('h2',{cls:'title',text:title})]),
table([[title],['People','num'],['Share','num']],rows.map(function(r){return[name(r.label,r),n0(r.people),total?Math.round(r.people/total*100)+'%':'-'];}))]);}
function drawActivity(d){var box=$('actBody'),t=d.totals,b=d.previous,full=!!d.full_tracking_since;box.textContent='';
var span=d.period.days===1?'the day before':'the '+d.period.days+' days before';
var was=function(v){return v+' in '+span;};
$('actPeriod').textContent=d.period.days===1?dayName(d.period.from):dayName(d.period.from)+' to '+dayName(d.period.to);
act.choices=d.country_choices||[];
box.appendChild(el('div',{cls:'info',role:'note',text:(full?'Screens, cart, checkout and time spent are recorded from app version 1.0.6, first seen on '+day(d.full_tracking_since)+'. People on older versions are undercounted.':'Screens, cart, checkout steps and time spent will appear once people have app version 1.0.6. Until then, visits are undercounted.')+' '+(act.team?'The team and testers are being counted.':plural(t.test_phones,'phone','phones')+' of the team and testers left out.')}));
var kept=Number(t.sales_amount)-Number(t.refunded_amount);
box.appendChild(el('div',{cls:'kpis'},[kpi('People',n0(t.active_people),was(n0(b.active_people))),kpi('New people',n0(t.new_people),was(n0(b.new_people))),kpi('Came back another day',n0(t.came_back),was(n0(b.came_back))),kpi('Using Clara now',n0(t.here_now),'In the last 30 minutes'),
kpi('Visits',n0(t.visits),was(n0(b.visits))),kpi('Time per visit',duration(t.seconds_per_visit),t.seconds_per_visit==null?(full?'Nothing recorded in this period':'Starts with app 1.0.6'):was(duration(b.seconds_per_visit))),kpi('Sign-ups',n0(t.signups),was(n0(b.signups))),kpi('Clear face scans',n0(t.scans),was(n0(b.scans))),
kpi('Added to cart',full?n0(t.cart_adds):'-',full?was(n0(b.cart_adds)):'Starts with app 1.0.6'),kpi('Paid orders',n0(t.paid_orders),'From '+plural(t.buyers,'buyer','buyers')+'. '+was(n0(b.paid_orders))),kpi('Sales',usd(t.sales_amount),was(usd(b.sales_amount))),kpi('Sales after refunds',usd(kept),plural(t.refunded_orders,'order','orders')+' refunded, '+usd(t.refunded_amount))]));
box.appendChild(el('div',{cls:'two'},[chart('People each day','People who used Clara.',d.daily,function(x){return x.active_people;},function(v){return plural(v,'person','people');}),
chart('Sales','Paid orders in US dollars each day, before refunds.',d.daily,function(x){return Number(x.sales_amount);},usd)]));
box.appendChild(el('div',{cls:'two'},[funnel('From welcome to sign-up','How many people reached each step. The share is of people who opened the welcome screen.',d.onboarding,'Nobody opened the welcome screen in this period.'),
funnel('From product to payment','How many people reached each step. The share is of people who viewed a product. '+plural(t.unpaid_orders,'order was','orders were')+' placed but not paid.',d.shopping,'These steps start with app version 1.0.6.')]));
box.appendChild(el('div',{cls:'two'},[share('Country',d.countries,countryName,t.active_people),share('City',d.cities,function(v,r){return v?placeName({city:v,region:r.region,country:r.country}):'Not known yet';},t.active_people)]));
box.appendChild(el('p',{cls:'cap',style:'margin:0 0 16px',text:'Places come from the internet connection, so a city can be wrong, above all on mobile data or a VPN. Clara does not use GPS.'}));
box.appendChild(block('Products','The top 20. Carts and wishlists are what signed-in customers have saved right now; the rest is for the period.',[table([['Product'],['Views','num hide-sm'],['Added to cart','num hide-sm'],['In carts now','num'],['Wishlists now','num hide-md'],['Sold','num'],['Sales','num hide-sm']],
d.products.map(function(p){return[el('div',{},[el('strong',{text:p.name}),el('span',{cls:'sub',text:p.brand||''})]),full?n0(p.views):'-',full?n0(p.cart_adds):'-',n0(p.in_carts_now),n0(p.in_wishlists_now),n0(p.sold),usd(p.sales_amount)];}))]));
box.appendChild(el('div',{cls:'two'},[share('Phone type',d.platforms,phoneName,t.active_people),share('Phone model',d.devices,function(v){return v||'Not known yet';},t.active_people)]));
box.appendChild(el('div',{cls:'two'},[share('System',d.systems,function(v){var x=String(v||'').split(' ');return systemName(x[0],x[1]);},t.active_people),share('Phone language',d.languages,languageName,t.active_people)]));
box.appendChild(el('div',{cls:'two'},[share('App version',d.versions,function(v){return v||'Unknown';},t.active_people),el('div',{cls:'card block',style:'margin:0'},[el('div',{cls:'top'},[el('h2',{cls:'title',text:'Screens'})]),table([['Screen'],['People','num'],['Times opened','num']],d.screens.map(function(r){return[screenName(r.label),n0(r.people),n0(r.times)];}),full?'No screens opened in this period.':'Starts with app version 1.0.6.')])]));
box.appendChild(block('Everything recorded','Each action in the period, and how many people did it.',[table([['Action'],['People','num'],['Times','num']],d.events.map(function(e){return[EVENT[e.name]||e.name,n0(e.people),n0(e.times)];}))]));filters();}
function who(){return (act.team?'&include_team=true':'')+(act.country?'&country='+act.country:'')+(act.platform?'&platform='+act.platform:'');}
/* Only the newest request may draw: a slow answer for an earlier period must not replace the one now chosen. */
function loadActivity(){filters();var r=range(),run=++act.run,tz='UTC';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';}catch(e){}
var box=$('actBody');$('pageError').textContent='';if(!box.firstChild)box.appendChild(el('p',{cls:'muted',text:'Loading...'}));box.className='loading';
return api('/admin/activity?from='+r.from+'&to='+r.to+'&tz='+encodeURIComponent(tz)+who()).then(function(d){if(run===act.run)drawActivity(d);}).catch(function(e){if(run===act.run){box.textContent='';fail(e);}}).then(function(){if(run===act.run)box.className='';});}
function loadCustomers(more){var run=++act.custRun,q=$('custSearch').value.trim();
return api('/admin/activity/people?offset='+(more&&act.next?act.next:0)+(q?'&search='+encodeURIComponent(q):'')+($('custKind').value?'&kind='+$('custKind').value:'')+who()).then(function(d){if(run!==act.custRun)return;var rows=$('custRows');if(!more)rows.textContent='';
d.items.forEach(function(c){var open=function(){location.hash='#person='+c.kind+'/'+c.id;};var tr=el('tr',{cls:'row',tabindex:'0',on:open},[el('td',{cls:'cust'},[el('strong',{text:c.kind==='phone'?'Guest':c.name||'No name yet'}),el('span',{cls:'sub',text:(c.kind==='phone'?'Not signed in':c.email||'')+(c.test?' \u00b7 '+(c.test==='team'?'Team account':'Tester'):'')})]),el('td',{text:when(c.last_seen)}),el('td',{text:c.country?placeName(c):'-'}),
el('td',{cls:'hide-sm'},[el('span',{text:c.device||(c.platform?phoneName(c.platform):'-')}),el('span',{cls:'sub',text:c.app_version?'App '+c.app_version:''})]),
el('td',{cls:'hide-md',text:day(c.first_seen)}),el('td',{cls:'num hide-sm',text:n0(c.cart_items)}),el('td',{cls:'num',text:n0(c.paid_orders)}),el('td',{cls:'num hide-sm',text:usd(c.spent)})]);
tr.addEventListener('keydown',function(e){if(e.key==='Enter')open();});rows.appendChild(tr);});
act.next=d.next_offset;$('custMoreBox').hidden=d.next_offset==null;if(!more||d.items.length)$('custCount').textContent=plural(d.total,'person','people');$('custEmpty').hidden=rows.children.length>0;}).catch(fail);}
function describe(e){var d=e.details||{},out=[];if(e.product)out.push(e.product);if(d.screen)out.push(screenName(d.screen));if(d.number)out.push('Order #'+d.number);if(d.amount!=null)out.push(usd(d.amount));if(d.seconds)out.push('after '+duration(Number(d.seconds)));if(d.quantity&&Number(d.quantity)>1)out.push('quantity '+d.quantity);
if(d.results)out.push(plural(d.results,'result','results'));if(d.method)out.push(DETAIL[d.method]||d.method);if(d.result)out.push(DETAIL[d.result]||d.result);return out.join(' · ');}
function drawCustomer(c){var box=$('customer');box.textContent='';var guest=c.kind==='phone',latest=c.phones[0]||{};
var sum=function(k){return c.phones.reduce(function(a,p){return a+Number(p[k]||0);},0);};
var mark=el('button',{cls:'btn ghost small',type:'button',text:c.test==='marked'?'Count this person again':'Mark as a tester',on:function(){mark.disabled=true;$('pageError').textContent='';
api('/admin/activity/people/'+c.kind+'/'+c.id+'/test',{method:'POST',body:{is_test:c.test!=='marked'}}).then(function(){c.test=c.test==='marked'?null:'marked';drawCustomer(c);}).catch(function(e){mark.disabled=false;fail(e);});}});
var note=c.test==='team'?'Team account: left out of the numbers.':c.test==='marked'?'Tester: left out of the numbers.':'Counted in the numbers.';
box.appendChild(el('div',{cls:'card detailHead'},[el('div',{},[el('h1',{cls:'title',text:guest?'Guest':c.name||'No name yet'}),el('div',{cls:'meta'},[el('span',{text:guest?'Not signed in':c.email||''}),el('span',{text:(guest?'First seen ':'Joined ')+day(c.first_seen)}),latest.country?el('span',{text:placeName(latest)}):null,el('span',{text:plural(sum('visits'),'visit','visits')}),sum('seconds')?el('span',{text:duration(sum('seconds'))+' in the app'}):null]),el('p',{cls:'small muted',style:'margin:8px 0 0',text:note})]),c.test==='team'?null:mark]));
var used=c.phones.length?el('div',{},c.phones.map(function(p){return el('div',{style:'margin:0 0 12px'},[el('div',{text:p.device||phoneName(p.platform)}),el('div',{cls:'small muted',text:[p.os_version?systemName(p.platform,p.os_version):null,p.app_version?'app '+p.app_version:null,p.country?placeName(p):null].filter(Boolean).join(' \u00b7 ')}),el('div',{cls:'small muted',text:'Last used '+when(p.last_seen)})]);})):el('p',{cls:'small muted',text:'No phone recorded yet.'});
var steps=el('ul',{cls:'timeline'},c.timeline.map(function(e){var id=(e.details||{}).order_id,text=describe(e);
return el('li',{},[el('strong',{text:EVENT[e.name]||e.name}),text?el('div',{cls:'small'},[id?el('a',{href:'#order='+id,text:text}):text]):null,el('span',{cls:'small muted',text:when(e.at)+(e.platform?' · '+phoneName(e.platform)+(e.app_version?' '+e.app_version:''):'')+(e.city?' \u00b7 '+e.city:'')})]);}));
var list=function(items){return items.length?el('div',{},items.map(function(i){return el('p',{style:'margin:0 0 8px',text:i.name+(i.quantity>1?' × '+i.quantity:'')});})):el('p',{cls:'small muted',text:'Empty.'});};
box.appendChild(el('div',{cls:'layout'},[el('div',{cls:'col'},[card('What they did',[c.timeline.length?steps:el('p',{cls:'small muted',text:'Nothing recorded yet.'}),c.timeline.length>=300?el('p',{cls:'small muted',text:'The newest 300 are shown.'}):null])]),
el('div',{cls:'col'},[card(c.phones.length>1?'Phones':'Phone',[used]),guest?null:card('In their cart now',[list(c.cart)]),guest?null:card('On their wishlist',[list(c.wishlist)]),card('What is not shown',[el('p',{cls:'small muted',style:'margin:0',text:'Face photos, scan findings, questionnaire answers, diary text and card details are private and never appear here.'})])])]));}
var custTimer=null;$('custSearch').addEventListener('input',function(){clearTimeout(custTimer);custTimer=setTimeout(function(){loadCustomers(false);},300);});
$('custKind').addEventListener('change',function(){loadCustomers(false);});
$('custMore').addEventListener('click',function(){loadCustomers(true);});
$('custBack').addEventListener('click',function(){location.hash='#activity';});
$('actReload').addEventListener('click',function(){loadActivity();loadCustomers(false);});
`;
