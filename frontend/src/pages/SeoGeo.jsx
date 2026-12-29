// Generated from design/templates/06-seo.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { CountryOptions } from '../lib/countries.jsx';
import { Fragment } from 'react';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { sToast, fmt, pageComponent } from '../shell/shared.js';
import { api } from '../lib/api.js';

// Analyses come from the seo engine: keyword data (20 credits), one Google result page per keyword (10 each) and,
// if asked, Google's AI answer per keyword (20 each). Google results are checked to the first page, so "not in top 10" is what a miss means.
const SEO={ list:[], loaded:false, loading:false };
const MARKETS=[['US','United States'],['GB','United Kingdom'],['CA','Canada']];
const hostOf=(v)=>{ try{ return new URL(/^https?:\/\//i.test(v)?v:'https://'+v).hostname.replace(/^www\./,'').toLowerCase(); }catch{ return String(v||'').toLowerCase(); } };
const ord=(n)=>n==null?'—':n+(['th','st','nd','rd'][((n%100)>>3^1&&(n%10)<4)?n%10:0]);
function loadSeo(self){ if(SEO.loading) return; SEO.loading=true; api.get('/seo/analyses').then(r=>{ SEO.list=r.analyses; }).catch(e=>sToast(self,e.message)).finally(()=>{ SEO.loading=false; SEO.loaded=true; self.setState({}); }); }
const PAGE={active:'seo',crumb:'SEO & GEO',
 state:{domain:'',market:'US',tab:'Search rankings',sortK:'pos',asc:true,running:false,kwText:'',ai:false},
 vals(self,S){ const set=(o)=>self.setState(o);
  if(!SEO.loaded) loadSeo(self);
  // With nothing typed yet, show the newest analysis instead of an empty page.
  const first=!S.domain.trim()?SEO.list[0]:null;
  const dom=first?first.summary.domain:hostOf(S.domain); const mk=first?first.summary.country:S.market;
  const an=SEO.list.find(a=>a.summary.domain===dom&&a.summary.country===mk);
  const base=an?an.ranks:[]; const geo=an?an.geo:[];
  const kws=base.slice().sort((a,b)=>{ const pa=a.position??999, pb=b.position??999; return S.sortK==='pos'?(S.asc?pa-pb:pb-pa):(S.asc?(a.volume||0)-(b.volume||0):(b.volume||0)-(a.volume||0)); });
  const sm=an?an.summary:null;
  const kwList=S.kwText.split(',').map(x=>x.trim()).filter(x=>x.length>1).slice(0,5);
  const est=kwList.length?20+kwList.length*(10+(S.ai?20:0)):0;
  const run=async()=>{ if(S.running) return; if(!dom){ sToast(self,'Enter a domain to analyse'); return; } if(!kwList.length){ sToast(self,'Add 1 to 5 keywords to check'); return; }
   set({running:true});
   try{ const {run}=await api.post('/engines/seo/runs',{input:{mode:'analyse',domain:dom,keywords:kwList,ai:S.ai,country:S.market},budget:est,label:dom});
    let r; for(let i=0;i<90;i++){ await new Promise(x=>setTimeout(x,2000)); r=await api.get('/engines/runs/'+run.id); if(!['QUEUED','RUNNING'].includes(r.run.status)) break; }
    if(r.run.status==='FAILED') sToast(self,r.run.note||'Analysis failed. No credits were charged.'); else sToast(self,'Analysis done for '+dom+(r.run.spent?' · '+r.run.spent+' credits':''));
    SEO.loaded=false; set({running:false}); }
   catch(e){ set({running:false}); sToast(self,e.message); } };
  const done=(an&&sm)?sm.tracked:0;
  return {domain:S.domain||(first?dom:''),set_domain:(e)=>set({domain:e.target.value}),market:mk,set_market:(e)=>set({market:e.target.value}),run:run,runForm:(e)=>{ if(e&&e.preventDefault)e.preventDefault(); run(); },runLabel:S.running?'Analysing…':'Analyse',runOp:S.running?0.6:1,
   kwText:S.kwText,set_kwText:(e)=>set({kwText:e.target.value}),ai:S.ai,set_ai:(e)=>set({ai:e.target.checked}),cost:est?est+' credits':'Add keywords to see the cost',
   prev:SEO.list.map(a=>({label:a.summary.domain+' · '+a.summary.country,pick:()=>set({domain:a.summary.domain,market:a.summary.country})})),hasPrev:SEO.list.length>0,
   kpis:[{label:'Keywords in top 3',value:an?String(sm.top3):'—',sub:an?'of '+sm.tracked+' checked':'Run an analysis',col:'#5fd6a8'},{label:'Keywords in top 10',value:an?String(sm.top10):'—',sub:an?sm.notRanked+' not on the first page':'First Google page only',col:'#5fd6a8'},{label:'Cited in AI answers',value:an&&sm.aiChecked?sm.aiCited+' / '+sm.aiChecked:'—',sub:an&&sm.aiChecked?'Google AI Overview':'Not checked',col:'#b8aea8'},{label:'Last analysed',value:an?new Date(an.at).toLocaleDateString(undefined,{day:'numeric',month:'short'}):'—',sub:an?(an.spent?an.spent+' credits used':'From saved results, no credits'):'No analysis for this domain',col:'#b8aea8'}],
   hasData:!!an,noData:!an,
   tabs:['Search rankings','AI answers'].map(t=>({label:t,on:S.tab===t,col:S.tab===t?'#f7f3f0':'#9a8f88',bd:S.tab===t?'#ff7f45':'transparent',pick:()=>set({tab:t})})),tabRank:S.tab==='Search rankings',tabAi:S.tab==='AI answers',
   arrPos:S.sortK==='pos'?(S.asc?'↑':'↓'):'',arrVol:S.sortK==='vol'?(S.asc?'↑':'↓'):'',sortPos:()=>set({sortK:'pos',asc:S.sortK==='pos'?!S.asc:true}),sortVol:()=>set({sortK:'vol',asc:S.sortK==='vol'?!S.asc:false}),
   kw:kws.map(k=>({k:k.query,pos:k.position==null?'Not in top 10':k.position,d:k.cpc==null?'—':'$'+k.cpc.toFixed(2),dcol:'#b8aea8',vol:k.volume==null?'—':fmt(k.volume),diff:k.difficulty||0,diffCol:(k.difficulty||0)>65?'#f0646b':((k.difficulty||0)>45?'#E6A44B':'#36C98F'),url:k.url?k.url.replace(/^https?:\/\/(www\.)?[^/]+/,'')||'/':(k.leader?'Leader: '+k.leader:'—')})),
   ai:geo.map(a=>({q:a.query,m:!a.hasAiOverview?'No AI answer':(a.cited?'Cited':'Not cited'),bg:a.cited?'rgba(54,201,143,.12)':'rgba(184,174,168,.1)',col:a.cited?'#5fd6a8':'#b8aea8',pos:ord(a.position),src:a.topSource||'—'}))}; }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "660px" }}>
        <h1 className="h1">{"SEO & GEO"}</h1>
        <div className="sub" style={{ fontSize: "13.5px" }}>Search rankings and visibility in AI-generated answers for any prospect's domain.</div>
      </div>
      <form onSubmit={v.runForm} style={{ display: "flex", gap: "8px", flex: "0 1 460px", width: "100%", maxWidth: "460px" }}>
        <label style={{ position: "relative", display: "flex", alignItems: "center", flex: "1", minWidth: "0" }}>
          <span style={{ position: "absolute", left: "10px", color: "#9a8f88", display: "flex" }}>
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
              <use href="#i-globe" />
            </svg>
          </span>
          <input
            className="fld"
            value={v.domain}
            onChange={v.set_domain}
            placeholder="Domain to analyse, e.g. example.com"
            aria-label="Domain"
            style={{ paddingLeft: "32px" }}
          />
        </label>
        <button
          type="button"
          onClick={v.run}
          className="pri"
          style={{ height: "36px", padding: "0 14px", borderRadius: "8px", fontSize: "13px", fontWeight: "500", opacity: v.runOp }}
        >
          {v.runLabel}
        </button>
      </form>
    </div>
    <section
      aria-label="Summary"
      style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: "12px" }}
    >
      {(v.kpis || []).map((k, i1) => (
        <div key={i1} className="card" style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "8px" }}>
          <span className="sub" style={{ fontSize: "13px" }}>{k.label}</span>
          <span className="mono" style={{ fontSize: "28px", letterSpacing: "-.02em" }}>{k.value}</span>
          <span style={{ fontSize: "12px", color: k.col }}>{k.sub}</span>
        </div>
      ))}
    </section>
    <section aria-label="Analysis settings" className="card" style={{ position: "relative", padding: "14px 16px", display: "flex", flexDirection: "column", gap: "10px" }}>
      <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
        <input className="fld" aria-label="Keywords" placeholder="Keywords to check, separated by commas (up to 5)" value={v.kwText} onChange={v.set_kwText} style={{ height: "36px", flex: "1 1 320px" }} />
        <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "#b8aea8" }}>
          <input type="checkbox" checked={v.ai} onChange={v.set_ai} />
          Also check Google AI answers
        </label>
        <span className="mono sub" style={{ fontSize: "12px" }}>{v.cost}</span>
      </div>
      {v.hasPrev ? (
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center", fontSize: "12px", color: "#9a8f88" }}>
          {"Analysed before: "}
          {(v.prev || []).map((p, i1) => (
            <button key={i1} onClick={p.pick} className="pill" style={{ height: "22px", background: "#1e1816", color: "#d2c9c3", border: "1px solid #352a26" }}>{p.label}</button>
          ))}
        </div>
      ) : null}
    </section>
    <section className="card" style={{ position: "relative", overflow: "hidden" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap", padding: "0 12px", borderBottom: "1px solid #2d2421" }}>
        <div role="tablist" style={{ display: "flex", gap: "2px" }}>
          {(v.tabs || []).map((t, i1) => (
            <button
              key={i1}
              role="tab"
              aria-selected={t.on}
              onClick={t.pick}
              className="tab"
              style={{ color: t.col, borderBottom: `2px solid ${t.bd}` }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="sw" style={{ width: "150px", margin: "6px 0" }}>
          <select
            className="fld"
            aria-label="Market"
            value={v.market}
            onChange={v.set_market}
            style={{ height: "30px", fontSize: "12.5px" }}
          >
            <CountryOptions by="code" />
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
        </div>
      </div>
      {v.noData ? (
        <div style={{ padding: "32px 16px", textAlign: "center" }} className="sub">No analysis for this domain and market yet. Enter keywords above and press Analyse.</div>
      ) : null}
      {v.hasData && v.tabRank ? (
        <div className="ovf">
          <table className="t" style={{ minWidth: "720px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "34%" }}>Keyword</th>
                <th scope="col" style={{ width: "12%" }}>
                  <button onClick={v.sortPos} style={{ font: "inherit", color: "inherit" }}>{"Position "}{v.arrPos}</button>
                </th>
                <th scope="col" style={{ width: "12%" }}>Cost per click</th>
                <th scope="col" style={{ width: "14%" }}>
                  <button onClick={v.sortVol} style={{ font: "inherit", color: "inherit" }}>{"Volume "}{v.arrVol}</button>
                </th>
                <th scope="col" style={{ width: "14%" }}>Difficulty</th>
                <th scope="col" style={{ width: "14%" }}>Ranking page</th>
              </tr>
            </thead>
            <tbody>
              {(v.kw || []).map((k, i1) => (
                <tr key={i1} className="trh">
                  <td style={{ fontWeight: "500" }}>{k.k}</td>
                  <td className="mono">{k.pos}</td>
                  <td>
                    <span className="mono" style={{ color: k.dcol }}>{k.d}</span>
                  </td>
                  <td className="mono">{k.vol}</td>
                  <td>
                    <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span style={{ width: "56px", height: "4px", borderRadius: "2px", background: "#211b19", overflow: "hidden" }}>
                        <span style={{ display: "block", width: `${k.diff}%`, height: "100%", background: k.diffCol }} />
                      </span>
                      <span className="mono sub">{k.diff}</span>
                    </span>
                  </td>
                  <td className="mono" style={{ color: "#b8aea8", fontSize: "12px" }}>{k.url}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {v.hasData && v.tabAi ? (
        <div className="ovf">
          <table className="t" style={{ minWidth: "720px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "42%" }}>Question people ask</th>
                <th scope="col" style={{ width: "16%" }}>Mentioned</th>
                <th scope="col" style={{ width: "14%" }}>Position</th>
                <th scope="col" style={{ width: "28%" }}>Top cited source</th>
              </tr>
            </thead>
            <tbody>
              {(v.ai || []).map((a, i1) => (
                <tr key={i1} className="trh">
                  <td>{a.q}</td>
                  <td>
                    <span className="pill" style={{ background: a.bg, color: a.col }}>
                      <span className="dot" style={{ background: a.col }} />
                      {a.m}
                    </span>
                  </td>
                  <td className="mono">{a.pos}</td>
                  <td className="mono" style={{ color: "#b8aea8", fontSize: "12px" }}>{a.src}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ padding: "12px 16px", borderTop: "1px solid #2d2421" }} className="sub">
            AI answers are checked live for the keywords you entered and can vary between runs.
          </div>
        </div>
      ) : null}
    </section>
  </>
);

const renderOverlays = (v) => (
  <>

  </>
);

export default createPage(Component, renderMain, renderOverlays);
