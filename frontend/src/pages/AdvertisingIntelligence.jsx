// Generated from design/templates/05-ads.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { CountryOptions } from '../lib/countries.jsx';
import { Fragment } from 'react';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { iniOf, sToast, TINTS, pageComponent } from '../shell/shared.js';
import { api } from '../lib/api.js';

// Advertisers come from the ads engine (Meta, Google, TikTok and LinkedIn ad libraries). One lookup costs 10 credits per platform.
const ADS={ list:[], loaded:false, loading:false };
const PL={meta:['Meta','Facebook and Instagram'],google:['Google','Search, display and video'],tiktok:['TikTok','In-feed video'],linkedin:['LinkedIn','Sponsored content']};
const dayDiff=(d)=>{ const t=Date.parse(d); return Number.isFinite(t)?Math.max(0,Math.round((Date.now()-t)/86400000)):null; };
const fmtOf=(f)=>{ f=String(f||'').toUpperCase(); return f.includes('VIDEO')?'Video':(f.includes('CAROUSEL')||f.includes('MULTI')?'Carousel':'Image'); };
function loadAds(self){ if(ADS.loading) return; ADS.loading=true; api.get('/advertisers').then(r=>{ ADS.list=r.advertisers.map(toAdv); }).catch(e=>sToast(self,e.message)).finally(()=>{ ADS.loading=false; ADS.loaded=true; self.setState({}); }); }
function toAdv(r,i){
  const ads=r.ads||[]; const name=r.input.advertiser;
  const plats=Object.entries(r.summary.platforms||{}).filter(([,v])=>v.ok).map(([k,v])=>[PL[k][0],v.ads,PL[k][1]]);
  const run=ads.map(a=>a.daysRunning).filter(n=>n!=null); const longest=run.length?Math.max(...run):0;
  const live=ads.some(a=>!a.end||dayDiff(a.end)<=14);
  const mixN={Image:0,Video:0,Carousel:0}; ads.forEach(a=>{ mixN[fmtOf(a.format)]++; }); const tot=ads.length||1;
  const mix=[Math.round(mixN.Image/tot*100),Math.round(mixN.Video/tot*100),Math.round(mixN.Carousel/tot*100)];
  const starts=ads.map(a=>a.start).filter(Boolean).sort();
  return {id:r.runId,name,domain:r.input.domain||'—',industry:'',country:r.input.country,platsRaw:plats,active:ads.length,total:r.summary.totalAds||0,longest,status:ads.length===0?'No ads':(live?'Active':'Paused'),lp:r.summary.opportunity||0,mix,first:starts[0]||'—',ads,idx:i,at:r.at};
}
const PAGE={active:'ads',crumb:'Advertising Intelligence',
 state:{view:'Grid',plat:'All',status:'Any status',sort:'Most active ads',q:'',open:null,fName:'',fDomain:'',fPl:{meta:true,google:true,tiktok:false,linkedin:false},running:false,fCountry:'US'},
 vals(self,S){ const set=(o)=>self.setState(o);
  if(!ADS.loaded) loadAds(self);
  const adv=ADS.list.map((a,i)=>{ const tt=TINTS[i%TINTS.length]; const st=a.status==='Active'?['rgba(54,201,143,.13)','#5fd6a8']:(a.status==='Paused'?['rgba(230,164,75,.12)','#efc085']:['rgba(154,143,136,.14)','#b8aea8']); const lp=a.lp;
   return {...a,tt,st,lpCol:lp<40?'#9a8f88':(lp<70?'#E6A44B':'#ff9a66')}; });
  const q=S.q.trim().toLowerCase();
  let list=adv.filter(a=>(S.plat==='All'||a.platsRaw.some(p=>p[0]===S.plat))&&(S.status==='Any status'||a.status===S.status)&&(!q||(a.name+' '+a.domain).toLowerCase().includes(q)));
  list=list.slice().sort((a,b)=>S.sort==='Longest running'?b.longest-a.longest:(S.sort==='Newest first'?Date.parse(b.at)-Date.parse(a.at):b.active-a.active));
  const cards=list.map(a=>({name:a.name,domain:a.domain,industry:a.industry,country:a.country,status:a.status,stBg:a.st[0],stCol:a.st[1],ini:iniOf(a.name),tintBg:a.tt[0],tintCol:a.tt[1],tintBd:a.tt[2],plats:a.platsRaw.map(p=>({n:p[0]})),platText:a.platsRaw.map(p=>p[0]).join(', '),active:a.active,longest:a.longest,lp:a.lp,lpCol:a.lpCol,fi:a.mix[0],fv:a.mix[1],fc:a.mix[2],mix:a.mix[0]+'% image · '+a.mix[1]+'% video · '+a.mix[2]+'% carousel',first:a.first,open:()=>set({open:a.id})}));
  const cur=adv.find(a=>a.id===S.open); let det={ini:'',tintBg:'',tintCol:'',tintBd:'',name:'',domain:'',stats:[],weeks:[],plats:[],ads:[]};
  if(cur){
   const now=Date.now(); const WK=7*86400000;
   const weeks=Array.from({length:12},(_,i)=>{ const end=now-(11-i)*WK, st=end-WK; return cur.ads.filter(a=>{ const s=Date.parse(a.start); const e=a.end?Date.parse(a.end):now; return Number.isFinite(s)&&s<=end&&(!Number.isFinite(e)||e>=st); }).length; }); const mx=Math.max(...weeks,1);
   const ads=cur.ads.slice().sort((x,y)=>(y.daysRunning||0)-(x.daysRunning||0)).slice(0,5).map(a=>{ const run=a.daysRunning; return {h:a.text||(fmtOf(a.format)+' ad'),f:fmtOf(a.format),p:(PL[a.platform]||[a.platform])[0],first:run==null?'date unknown':run+' days ago',run:run==null?'—':run+'d',col:run>45?'#ff9a66':'#b8aea8'}; });
   det={ini:iniOf(cur.name),tintBg:cur.tt[0],tintCol:cur.tt[1],tintBd:cur.tt[2],name:cur.name,domain:cur.domain,
    stats:[{v:cur.active,l:'Ads found'},{v:cur.longest+'d',l:'Longest run'},{v:cur.platsRaw.length,l:'Platforms'}],
    weeks:weeks.map((v,i)=>({h:Math.round(v/mx*100),t:'Week '+(i+1)+': '+v+' active ads',bg:i===11?'#ff7f45':'#3a2418'})),
    plats:cur.platsRaw.map(p=>({n:p[0],d:p[2],c:p[1]})),ads}; }
  const sel=(k)=>({[k]:S[k],['set_'+k]:(e)=>set({[k]:e.target.value})});
  const all=adv.flatMap(a=>a.ads); const runs=all.map(a=>a.daysRunning).filter(n=>n!=null).sort((x,y)=>x-y);
  const chosen=Object.keys(S.fPl).filter(k=>S.fPl[k]); const est=chosen.length*10;
  const lookup=async()=>{ if(S.running) return; const name=S.fName.trim(); if(name.length<2){ sToast(self,'Enter the business name'); return; } if(!chosen.length){ sToast(self,'Pick at least one platform'); return; }
   set({running:true});
   try{ const {run}=await api.post('/engines/ads/runs',{input:{advertiser:name,...(S.fDomain.trim()?{domain:S.fDomain.trim()}:{}),platforms:chosen,country:S.fCountry},budget:est,label:name});
    let r; for(let i=0;i<60;i++){ await new Promise(x=>setTimeout(x,2000)); r=await api.get('/engines/runs/'+run.id); if(!['QUEUED','RUNNING'].includes(r.run.status)) break; }
    if(r.run.status==='FAILED') sToast(self,r.run.note||'Lookup failed. No credits were charged.'); else sToast(self,'Found '+(r.run.summary.totalAds||0)+' ads for '+name+(r.run.spent?' · '+r.run.spent+' credits':''));
    ADS.loaded=false; set({running:false,fName:'',fDomain:''}); }
   catch(e){ set({running:false}); sToast(self,e.message); } };
  return Object.assign({},sel('status'),sel('sort'),sel('q'),{
   fCountry:S.fCountry,set_fCountry:(e)=>set({fCountry:e.target.value}),fName:S.fName,set_fName:(e)=>set({fName:e.target.value}),fDomain:S.fDomain,set_fDomain:(e)=>set({fDomain:e.target.value}),
   fPlats:Object.keys(PL).map(k=>({label:PL[k][0],on:!!S.fPl[k],bg:S.fPl[k]?'#3a2418':'transparent',col:S.fPl[k]?'#f7f3f0':'#9a8f88',pick:()=>set({fPl:{...S.fPl,[k]:!S.fPl[k]}})})),
   lookup,lookupLabel:S.running?'Looking up…':'Look up ads',lookupCost:est+' credits',fKey:(e)=>{ if(e.key==='Enter') lookup(); },
   viewTabs:[['Grid','grid'],['Table','table']].map(v=>({label:v[0],on:S.view===v[0],bg:S.view===v[0]?'#3a2418':'transparent',col:S.view===v[0]?'#f7f3f0':'#9a8f88',pick:()=>set({view:v[0]})})),
   isGrid:S.view==='Grid'&&cards.length>0,isTable:S.view==='Table'&&cards.length>0,empty:cards.length===0,cards:cards,
   kpis:[{l:'Advertisers looked up',v:String(adv.length),s:'newest lookup per business'},{l:'Currently active',v:String(adv.filter(a=>a.status==='Active').length),s:'running ads in the last 14 days'},{l:'Median run time',v:(runs.length?runs[Math.floor(runs.length/2)]:0)+' days',s:'across all ads found'},{l:'Ads found',v:String(all.length),s:'images, videos, text'}],
   plats:['All','Meta','Google','TikTok','LinkedIn'].map(p=>({label:p,on:S.plat===p,bg:S.plat===p?'#3a2418':'transparent',col:S.plat===p?'#f7f3f0':'#9a8f88',pick:()=>set({plat:p})})),
   clear:()=>set({plat:'All',status:'Any status',q:''}),exportAds:()=>{ const rows=[['Advertiser','Platform','Ad text','Format','First seen','Last seen','Days running','URL']].concat(all.length?adv.flatMap(a=>a.ads.map(x=>[a.name,x.platform,x.text,x.format,x.start,x.end,x.daysRunning,x.url])):[]); const csv=rows.map(r=>r.map(c=>'"'+String(c??'').replace(/"/g,'""')+'"').join(',')).join('\n'); const u=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); const l=document.createElement('a'); l.href=u; l.download='ads.csv'; l.click(); URL.revokeObjectURL(u); },
   open:!!cur,a:det,closeAd:()=>set({open:null}),addLead:async()=>{ if(!cur) return; try{ const r=await api.post('/leads/from-company',{source:'advertisers',company:cur.name,website:cur.domain&&cur.domain!=='—'?cur.domain:undefined}); set({open:null}); sToast(self,r.added?cur.name+' added to Lead Generation':cur.name+' is already a lead'); }catch(e){ sToast(self,e.message); } }}); }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "680px" }}>
        <h1 className="h1">Advertising Intelligence</h1>
        <div className="sub" style={{ fontSize: "13.5px" }}>See which businesses are running ads, on which platforms and for how long.</div>
      </div>
      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
        <div className="seg" role="tablist" aria-label="View">
          {(v.viewTabs || []).map((vv, i1) => (
            <button
              key={i1}
              role="tab"
              aria-selected={vv.on}
              onClick={vv.pick}
              style={{ background: vv.bg, color: vv.col, display: "flex", alignItems: "center", gap: "6px" }}
            >
              {vv.label}
            </button>
          ))}
        </div>
        <button onClick={v.exportAds} className="btn">
          <svg
            className="i"
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <use href="#i-download" />
          </svg>
          {" Export"}
        </button>
      </div>
    </div>
    <div
      role="note"
      style={{ position: "relative", display: "flex", gap: "12px", alignItems: "flex-start", padding: "12px 14px", borderRadius: "10px", background: "#1a110c", border: "1px solid #33200f" }}
    >
      <span style={{ color: "#ff9a66", display: "flex", marginTop: "1px" }}>
        <svg
          className="i"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <use href="#i-info" />
        </svg>
      </span>
      <div style={{ fontSize: "13px", color: "#b8aea8", lineHeight: "1.5" }}>
        <span style={{ color: "#f7f3f0" }}>Ad spend is not available.</span>
        {" Public ad libraries do not publish budgets, so Scrapier reports only what it can observe: active creatives, formats, platforms and run duration. Spend is never estimated."}
      </div>
    </div>
    <section aria-label="Look up an advertiser" className="card" style={{ position: "relative", padding: "14px 16px", display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
      <input className="fld" aria-label="Business name" placeholder="Business name, e.g. Nike" value={v.fName} onChange={v.set_fName} onKeyDown={v.fKey} style={{ height: "36px", flex: "1 1 200px" }} />
      <input className="fld" aria-label="Website domain" placeholder="Website (helps Google), e.g. nike.com" value={v.fDomain} onChange={v.set_fDomain} onKeyDown={v.fKey} style={{ height: "36px", flex: "1 1 200px" }} />
      <div className="seg" role="group" aria-label="Platforms to check">
        {(v.fPlats || []).map((p, i1) => (
          <button key={i1} aria-pressed={p.on} onClick={p.pick} style={{ background: p.bg, color: p.col }}>{p.label}</button>
        ))}
      </div>
      <select className="fld" aria-label="Country" value={v.fCountry} onChange={v.set_fCountry} style={{ height: "36px", width: "190px" }}><CountryOptions by="code" /></select>
      <button onClick={v.lookup} className="pri" style={{ height: "36px" }}>{v.lookupLabel}</button>
      <span className="mono sub" style={{ fontSize: "12px" }}>{v.lookupCost}</span>
    </section>
    <section
      aria-label="Summary"
      style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: "12px" }}
    >
      {(v.kpis || []).map((k, i1) => (
        <div key={i1} className="card" style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: "6px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#9a8f88", fontSize: "12.5px" }}>
            <span style={{ display: "flex" }}>
              <svg
                className="i"
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <use href="#i-megaphone" />
              </svg>
            </span>
            {k.l}
          </div>
          <div className="mono" style={{ fontSize: "26px", fontWeight: "500" }}>{k.v}</div>
          <div className="sub" style={{ fontSize: "12px" }}>{k.s}</div>
        </div>
      ))}
    </section>
    <section
      className="card"
      style={{ position: "relative", padding: "12px 14px", display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}
    >
      <div className="seg" role="group" aria-label="Platform">
        {(v.plats || []).map((p, i1) => (
          <button key={i1} aria-pressed={p.on} onClick={p.pick} style={{ background: p.bg, color: p.col }}>{p.label}</button>
        ))}
      </div>
      <label className="lbl" style={{ gap: "0" }}>
        <span className="sw" style={{ minWidth: "150px" }}>
          <select className="fld" aria-label="Status" value={v.status} onChange={v.set_status} style={{ height: "34px" }}>
            <option>Any status</option>
            <option>Active</option>
            <option>Paused</option>
            <option>No ads</option>
          </select>
          <span className="swi">
            <svg
              className="i"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <use href="#i-chevron-down" />
            </svg>
          </span>
        </span>
      </label>
            <label className="lbl" style={{ gap: "0" }}>
        <span className="sw" style={{ minWidth: "150px" }}>
          <select className="fld" aria-label="Sort" value={v.sort} onChange={v.set_sort} style={{ height: "34px" }}>
            <option>Most active ads</option>
            <option>Longest running</option>
            <option>Newest first</option>
          </select>
          <span className="swi">
            <svg
              className="i"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <use href="#i-chevron-down" />
            </svg>
          </span>
        </span>
      </label>
      <label style={{ position: "relative", display: "flex", alignItems: "center", marginLeft: "auto" }}>
        <span style={{ position: "absolute", left: "10px", color: "#9a8f88", display: "flex" }}>
          <svg
            className="i"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <use href="#i-search" />
          </svg>
        </span>
        <input
          className="fld"
          value={v.q}
          onChange={v.set_q}
          placeholder="Search advertisers"
          aria-label="Search advertisers"
          style={{ width: "220px", height: "34px", paddingLeft: "30px" }}
        />
      </label>
    </section>
    {v.isGrid ? (
      <section
        aria-label="Advertisers"
        style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(310px,1fr))", gap: "14px" }}
      >
        {(v.cards || []).map((c, i1) => (
          <button
            key={i1}
            onClick={c.open}
            className="card cardh"
            style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "14px", textAlign: "left", width: "100%", transition: "border-color .15s,background .15s" }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
              <span style={{ width: "36px", height: "36px", borderRadius: "9px", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "12.5px", fontWeight: "600", background: c.tintBg, color: c.tintCol, border: `1px solid ${c.tintBd}` }}>
                {c.ini}
              </span>
              <span style={{ display: "flex", flexDirection: "column", minWidth: "0", flex: "1" }}>
                <span style={{ fontSize: "14.5px", fontWeight: "500", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {c.name}
                </span>
                <span
                  className="mono"
                  style={{ fontSize: "11.5px", color: "#ff9a66", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                >
                  {c.domain}
                </span>
              </span>
              <span className="pill" style={{ background: c.stBg, color: c.stCol }}>
                <span className="dot" style={{ background: c.stCol }} />
                {c.status}
              </span>
            </div>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              {(c.plats || []).map((p, i2) => (
                <span
                  key={i2}
                  className="pill"
                  style={{ height: "20px", fontSize: "11.5px", background: "#1e1816", color: "#d2c9c3", border: "1px solid #352a26" }}
                >
                  {p.n}
                </span>
              ))}
              <span className="sub" style={{ fontSize: "12px", marginLeft: "auto" }}>{c.country}</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: "10px" }}>
              <div>
                <div className="mono" style={{ fontSize: "20px", fontWeight: "500" }}>{c.active}</div>
                <div className="sub" style={{ fontSize: "11.5px" }}>Ads found</div>
              </div>
              <div>
                <div className="mono" style={{ fontSize: "20px", fontWeight: "500" }}>
                  {c.longest}
                  <span style={{ fontSize: "12px", color: "#9a8f88" }}>d</span>
                </div>
                <div className="sub" style={{ fontSize: "11.5px" }}>Longest run</div>
              </div>
              <div>
                <div className="mono" style={{ fontSize: "20px", fontWeight: "500", color: c.lpCol }}>{c.lp}</div>
                <div className="sub" style={{ fontSize: "11.5px" }}>Opportunity</div>
              </div>
            </div>
            <div>
              <div style={{ display: "flex", height: "6px", borderRadius: "3px", overflow: "hidden", gap: "2px" }}>
                <span style={{ width: `${c.fi}%`, background: "#f2682a" }} />
                <span style={{ width: `${c.fv}%`, background: "#ff8a4c" }} />
                <span style={{ width: `${c.fc}%`, background: "#ff9a66" }} />
              </div>
              <div className="sub" style={{ fontSize: "11.5px", marginTop: "6px" }}>{c.mix}</div>
              <div style={{ fontSize: "11.5px", marginTop: "3px", color: "#6e625c", display: "flex", alignItems: "center", gap: "5px" }}>
                <svg
                  className="i"
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <use href="#i-lock" />
                </svg>
                {" Spend: not available"}
              </div>
            </div>
          </button>
        ))}
      </section>
    ) : null}
    {v.isTable ? (
      <section className="card" style={{ position: "relative", overflow: "hidden" }}>
        <div className="ovf">
          <table className="t" style={{ minWidth: "900px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "26%" }}>Advertiser</th>
                <th scope="col" style={{ width: "14%" }}>Platforms</th>
                <th scope="col" style={{ width: "10%" }}>Status</th>
                <th scope="col" style={{ width: "9%" }}>Active ads</th>
                <th scope="col" style={{ width: "11%" }}>Longest run</th>
                <th scope="col" style={{ width: "11%" }}>First seen</th>
                <th scope="col" style={{ width: "10%" }}>Opportunity</th>
                <th scope="col" style={{ width: "9%" }}>Spend</th>
              </tr>
            </thead>
            <tbody>
              {(v.cards || []).map((c, i1) => (
                <tr key={i1} className="trh">
                  <td>
                    <button onClick={c.open} style={{ display: "flex", flexDirection: "column", textAlign: "left" }}>
                      <span style={{ fontSize: "13.5px", fontWeight: "500" }}>{c.name}</span>
                      <span className="mono" style={{ fontSize: "11.5px", color: "#ff9a66" }}>{c.domain}</span>
                    </button>
                  </td>
                  <td style={{ color: "#b8aea8" }}>{c.platText}</td>
                  <td>
                    <span className="pill" style={{ background: c.stBg, color: c.stCol }}>
                      <span className="dot" style={{ background: c.stCol }} />
                      {c.status}
                    </span>
                  </td>
                  <td className="mono">{c.active}</td>
                  <td className="mono">{c.longest}{" days"}</td>
                  <td className="mono" style={{ color: "#b8aea8" }}>{c.first}</td>
                  <td className="mono" style={{ color: c.lpCol }}>{c.lp}</td>
                  <td style={{ color: "#9a8f88" }}>Not available</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    ) : null}
    {v.empty ? (
      <div
        className="card"
        style={{ padding: "48px 20px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}
      >
        <span style={{ color: "#46372f", display: "flex" }}>
          <svg
            className="i"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <use href="#i-megaphone" />
          </svg>
        </span>
        <div style={{ fontSize: "14px" }}>No advertisers match these filters</div>
        <div className="sub">Look up a business above, or clear the filters.</div>
        <button onClick={v.clear} className="btn" style={{ marginTop: "6px" }}>Clear filters</button>
      </div>
    ) : null}
  </>
);

const renderOverlays = (v) => (
  <>
    {v.open ? (
      <>
        <div
          onClick={v.closeAd}
          style={{ position: "fixed", inset: "0", background: "rgba(8,6,5,.55)", zIndex: "70", animation: "fd .2s ease-out" }}
        />
        <aside
          role="dialog"
          aria-label="Advertiser details"
          aria-modal="true"
          style={{ position: "fixed", top: "0", right: "0", bottom: "0", width: "min(520px,100vw)", background: "#0e0c0b", borderLeft: "1px solid #352a26", zIndex: "80", display: "flex", flexDirection: "column", animation: "sl .24s cubic-bezier(.2,.7,.2,1)", boxShadow: "-24px 0 60px rgba(0,0,0,.5)" }}
        >
          <div style={{ padding: "18px 20px", display: "flex", alignItems: "flex-start", gap: "12px", borderBottom: "1px solid #2d2421" }}>
            <span style={{ width: "42px", height: "42px", borderRadius: "10px", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "15px", fontWeight: "600", background: v.a.tintBg, color: v.a.tintCol, border: `1px solid ${v.a.tintBd}` }}>
              {v.a.ini}
            </span>
            <div style={{ flex: "1", minWidth: "0" }}>
              <div style={{ fontSize: "17px", fontWeight: "500", letterSpacing: "-.015em" }}>{v.a.name}</div>
              <div className="mono" style={{ fontSize: "12px", color: "#ff9a66" }}>{v.a.domain}</div>
            </div>
            <button aria-label="Close" onClick={v.closeAd} className="ib">
              <svg
                className="i"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <use href="#i-x" />
              </svg>
            </button>
          </div>
          <div style={{ flex: "1", overflowY: "auto", padding: "18px 20px 24px", display: "flex", flexDirection: "column", gap: "20px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: "10px" }}>
              {(v.a.stats || []).map((s, i1) => (
                <div key={i1} style={{ padding: "12px", borderRadius: "10px", background: "#141010", border: "1px solid #2d2421" }}>
                  <div className="mono" style={{ fontSize: "20px", fontWeight: "500" }}>{s.v}</div>
                  <div className="sub" style={{ fontSize: "11.5px" }}>{s.l}</div>
                </div>
              ))}
            </div>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "10px" }}>
                <span className="sec">ACTIVE ADS, LAST 12 WEEKS</span>
                <span className="mono sub" style={{ fontSize: "11.5px" }}>observed weekly</span>
              </div>
              <div style={{ display: "flex", alignItems: "flex-end", gap: "5px", height: "80px", paddingBottom: "1px", borderBottom: "1px solid #2d2421" }}>
                {(v.a.weeks || []).map((w, i1) => (
                  <div
                    key={i1}
                    title={w.t}
                    style={{ flex: "1", height: `${w.h}%`, minHeight: "3px", borderRadius: "3px 3px 0 0", background: w.bg }}
                  />
                ))}
              </div>
            </div>
            <div>
              <div className="sec" style={{ marginBottom: "8px" }}>PLATFORMS AND FORMATS</div>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {(v.a.plats || []).map((p, i1) => (
                  <div
                    key={i1}
                    style={{ display: "flex", alignItems: "center", gap: "12px", padding: "10px 12px", borderRadius: "9px", background: "#141010", border: "1px solid #211b19" }}
                  >
                    <span style={{ fontSize: "13px", width: "90px" }}>{p.n}</span>
                    <span style={{ flex: "1", fontSize: "12.5px", color: "#b8aea8" }}>{p.d}</span>
                    <span className="mono" style={{ fontSize: "12.5px" }}>{p.c}{" ads"}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="sec" style={{ marginBottom: "8px" }}>OBSERVED CREATIVES</div>
              <div style={{ border: "1px solid #2d2421", borderRadius: "10px", overflow: "hidden" }}>
                {(v.a.ads || []).map((c, i1) => (
                  <div
                    key={i1}
                    style={{ display: "flex", alignItems: "center", gap: "12px", padding: "11px 12px", borderBottom: "1px solid #211b19", background: "#141010" }}
                  >
                    <span style={{ width: "30px", height: "30px", borderRadius: "7px", background: "#1e1816", border: "1px solid #352a26", display: "flex", alignItems: "center", justifyContent: "center", color: "#b8aea8", flex: "none" }}>
                      <svg
                        className="i"
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <use href="#i-image" />
                      </svg>
                    </span>
                    <span style={{ flex: "1", minWidth: "0", display: "flex", flexDirection: "column" }}>
                      <span style={{ fontSize: "13px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.h}</span>
                      <span className="sub" style={{ fontSize: "11.5px" }}>{c.f}{" · "}{c.p}{" · first seen "}{c.first}</span>
                    </span>
                    <span className="mono" style={{ fontSize: "12px", color: c.col }}>{c.run}</span>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ padding: "14px", borderRadius: "10px", background: "#141010", border: "1px dashed #46372f", display: "flex", gap: "12px" }}>
              <span style={{ color: "#9a8f88", display: "flex", marginTop: "1px" }}>
                <svg
                  className="i"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <use href="#i-lock" />
                </svg>
              </span>
              <div>
                <div style={{ fontSize: "13.5px" }}>Spend: not available</div>
                <div className="sub" style={{ marginTop: "3px", lineHeight: "1.5" }}>
                  This advertiser's budget is not published by the ad platforms. Run time and creative count are the strongest public signals.
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                onClick={v.addLead}
                className="pri"
                style={{ flex: "1", height: "38px", borderRadius: "8px", fontSize: "13px", fontWeight: "500", display: "flex", alignItems: "center", justifyContent: "center", gap: "7px", textAlign: "center" }}
              >
                <svg
                  className="i"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <use href="#i-user-plus" />
                </svg>
                {" Add to leads"}
              </button>
              <a href="/auditor" className="btn" style={{ height: "38px" }}>
                <svg
                  className="i"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <use href="#i-scan" />
                </svg>
                {" Audit landing page"}
              </a>
            </div>
          </div>
        </aside>
      </>
    ) : null}
  </>
);

export default createPage(Component, renderMain, renderOverlays);
