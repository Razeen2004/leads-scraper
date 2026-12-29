// Generated from design/templates/09-tasks.html by tools/design-import/convert.mjs.
// The design's template language was converted to JSX; from here on edit this file directly.
import { Fragment } from 'react';
import { DCLogic, createPage, createFullPage, cssObj, noop } from '../dc/runtime.jsx';
import { sToast, fmt, pageComponent } from '../shell/shared.js';
import { shell } from '../shell/store.js';
import { api } from '../lib/api.js';
import { CountryOptions } from '../lib/countries.jsx';

// Types the backend can run. (A scheduled report email is left out on purpose: the platform sends no email.)
const TYPES=[
 ['Lead discovery','Search Google Maps for a keyword and place, up to 10,000 businesses, and tag them.','Lead discovery','LEAD'],
 ['Website audit','Audit the websites of leads (by tag or collection) that have not been audited yet.','Audit','AUDIT'],
 ['SEO analysis','Keyword demand and Google rank for each lead’s website.','SEO','SEO'],
 ['GEO check','Does Google’s AI answer name this business when people ask about its trade?','GEO','GEO'],
 ['Job openings','Is the business hiring? Hiring is a sign it needs help.','Jobs','JOBS'],
 ['Sales intelligence','Funding, company size and customer sentiment for each lead.','Sales','SALES'],
 ['Advertising scan','Check whether each lead runs ads on Meta, Google, TikTok or LinkedIn.','Ads','ADS'],
 ['Pipeline (automation)','Chain steps in order: find leads, audit, SEO, GEO, jobs, sales, ads.','Pipeline','PIPELINE']];
const TYPE_NAME={LEAD:'Lead discovery',AUDIT:'Website audit',SEO:'SEO analysis',GEO:'GEO check',JOBS:'Job openings',SALES:'Sales intelligence',ADS:'Advertising scan',PIPELINE:'Pipeline'};
const STEP_ORDER=[['LEAD','Find leads'],['AUDIT','Audit websites'],['SEO','SEO analysis'],['GEO','GEO check'],['JOBS','Job openings'],['SALES','Sales intelligence'],['ADS','Advertising scan']];
const PER_COST={AUDIT:10,SEO:40,GEO:20,JOBS:10,SALES:40,ADS:20};
const LV={INFO:'#9a8f88',WARN:'#E6A44B',ERROR:'#F0646B'};
const STY={Running:['rgba(242,104,42,.14)','#ffae85'],Scheduled:['rgba(255,138,76,.15)','#ffc09a'],Paused:['rgba(230,164,75,.12)','#efc085'],Failed:['rgba(240,100,107,.14)','#f58a90'],Completed:['rgba(54,201,143,.12)','#5fd6a8']};
const DAYS=['Sundays','Mondays','Tuesdays','Wednesdays','Thursdays','Fridays','Saturdays'];
const when=(d)=>d?new Date(d).toLocaleString([], {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'—';
const schedText=(sc)=>{ const t=sc.time; if(sc.freq==='NOW') return 'Ran once, on demand'; if(sc.freq==='ONCE') return 'Once, '+t; if(sc.freq==='DAILY') return 'Daily, '+t; if(sc.freq==='MONTHLY') return '1st of month, '+t; const d=sc.days||[]; return (d.length===5&&!d.includes(0)&&!d.includes(6)?'Weekdays':d.map(x=>DAYS[x]).join(', '))+', '+t; };
const dur=(a,b)=>{ if(!b) return '—'; const sec=Math.round((new Date(b)-new Date(a))/1000); return sec<60?sec+'s':Math.floor(sec/60)+'m '+(sec%60)+'s'; };
const resText=(r)=>{ const x=r.result||{}; if(x.steps) return x.steps.map(t=>({LEAD:(t.found??0)+' leads',AUDIT:(t.audited??0)+' audits'}[t.type]||(t.done??t.refreshed??0)+' '+t.type.toLowerCase())).join(' → ')||'No data'; if(x.found!=null) return x.found+' leads'; if(x.audited!=null) return x.audited+' audits'; if(x.done!=null) return x.done+' done'+(x.failed?', '+x.failed+' failed':''); if(x.refreshed!=null) return x.refreshed+' advertisers'; return 'No data'; };
// What a running task is doing right now, from the numbers the server writes while it works.
const liveText=(t)=>{ const x=(t.lastRun&&t.lastRun.result)||{}; const n=x.found!=null?x.found+' of '+x.target+' leads':x.audited!=null?x.audited+' of '+x.total+' audited':x.done!=null?x.done+' of '+x.total+' done':x.refreshed!=null?x.refreshed+' of '+x.total:''; return [x.stage,n].filter(Boolean).join(' · ')||'Starting…'; };
// Server data lives at module level; the screen re-renders after each load.
const TK={tasks:[],runs:[],cols:[],tags:[],log:{id:null,lines:[]},loaded:false,loading:false,timer:null};
const NR={sig:'',pending:null,next:null,tz:''}; // the server's answer to "when would this schedule first run?"
function loadTasks(self,sel){ if(TK.loading) return; TK.loading=true;
 Promise.all([api.get('/tasks'),api.get('/tasks/runs'),api.get('/collections'),api.get('/tags')]).then(async([t,r,c,g])=>{ TK.tasks=t.tasks; TK.runs=r.runs; TK.cols=c.collections; TK.tags=g.tags; const id=sel||(t.tasks[0]&&t.tasks[0].id); if(id){ const l=await api.get('/tasks/'+id+'/log'); TK.log={id,lines:(l.run&&l.run.log)||[]}; } else TK.log={id:null,lines:[]}; })
 .catch(e=>sToast(self,e.message)).finally(()=>{ TK.loading=false; TK.loaded=true; const busy=TK.tasks.some(t=>t.status==='Running'); if(busy&&!TK.timer) TK.timer=setInterval(()=>{ TK.loaded=false; self.setState({}); },2000); if(!busy&&TK.timer){ clearInterval(TK.timer); TK.timer=null; } self.setState({}); }); }
const PAGE={active:'tasks',crumb:'Tasks & Schedules',
 state:{sel:null,tab:'Tasks',wiz:false,step:1,ttype:0,tname:'',tq:'',tcountry:'United States',tcity:'',tmax:300,tlimit:20,tcol:'',ttag:'',tfilter:'',tcc:'us',tsteps:['LEAD','AUDIT','SEO'],budgetTouched:false,runNow:false,freq:'Weekly',tdays:[1],ttime:'02:00',tbudget:2000,tstop:true,qTouched:false,busy:false,poll:0},
 vals(self,S){ const set=(o)=>self.setState(o);
  const reload=()=>{ TK.loaded=false; set({}); };
  shell.live['/tasks']=reload;
  // Load on first view; the 3 s timer marks the data stale while a task is running.
  if(!TK.loading&&!TK.loaded) setTimeout(()=>loadTasks(self,S.sel),0);
  const tasks=TK.tasks; const cur=tasks.find(t=>t.id===S.sel)||tasks[0];
  if(cur&&TK.log.id!==cur.id&&!TK.loading) setTimeout(()=>loadTasks(self,cur.id),0);
  const rows=tasks.map(t=>{ const st=STY[t.status]; const on=cur&&t.id===cur.id; const used=t.lastRun?t.lastRun.spent:0; return {name:t.name,type:TYPE_NAME[t.type]||t.type,sched:schedText(t.sched),status:t.status,stBg:st[0],stCol:st[1],used:fmt(used),budget:fmt(t.budget),pct:Math.min(100,used/t.budget*100).toFixed(0),next:t.status==='Running'?'In progress':t.paused?'Paused':t.nextRunAt?when(t.nextRunAt):'Not scheduled',live:t.status==='Running'?liveText(t):'',running:t.status==='Running',stop:async()=>{ try{ await api.post('/tasks/'+t.id+'/stop'); sToast(self,'Stopping “'+t.name+'”… it finishes the lead it is on'); }catch(e){ sToast(self,e.message); } },bg:on?'#181312':'transparent',pick:()=>set({sel:t.id}),
   toggleLabel:t.paused?'Resume':'Pause',toggle:async()=>{ try{ await api.patch('/tasks/'+t.id,{paused:!t.paused}); sToast(self,t.name+(t.paused?' resumed':' paused')); reload(); }catch(e){ sToast(self,e.message); } },
   run:async()=>{ if(!window.confirm('Run “'+t.name+'” now? It can spend up to '+fmt(t.budget)+' credits.')) return; try{ await api.post('/tasks/'+t.id+'/run'); set({sel:t.id}); sToast(self,'Running “'+t.name+'” now'); TK.loaded=false; setTimeout(()=>set({}),600); }catch(e){ sToast(self,e.message); } },
   remove:async()=>{ if(!window.confirm('Delete “'+t.name+'” and its run history?')) return; try{ await api.del('/tasks/'+t.id); sToast(self,'Task deleted'); set({sel:null}); reload(); }catch(e){ sToast(self,e.message); } }}; });
  const log=(TK.log.id===(cur&&cur.id)?TK.log.lines:[]).map(l=>({t:new Date(l.t).toLocaleTimeString([], {hour12:false}),lv:l.lv,m:l.m,col:LV[l.lv]}));
  const running=tasks.filter(t=>t.status==='Running').length;
  const names=['Task type','Targets','Schedule','Review']; const S1=S.step===1,S2=S.step===2,S3=S.step===3,S4=S.step===4;
  const T=TYPES[S.ttype]; const code=T[3]; const isPipe=code==='PIPELINE'; const hasLead=code==='LEAD'||(isPipe&&S.tsteps.includes('LEAD'));
  const lim=Math.max(1,Math.min(10000,Number(S.tlimit)||1)); const leadEst=Math.ceil(S.tmax/20)*10;
  const est=code==='LEAD'?leadEst:isPipe?S.tsteps.reduce((n,k)=>n+(k==='LEAD'?leadEst:lim*PER_COST[k]),0):lim*PER_COST[code];
  const budget=S.budgetTouched?Math.round(Number(S.tbudget))||0:Math.max(100,Math.ceil(est/10)*10);
  const qBad=S.qTouched&&S2&&!S.tq.trim()&&hasLead;
  const freq=S.freq==='Run now'?'NOW':S.freq==='Once'?'ONCE':S.freq==='Daily'?'DAILY':S.freq==='Monthly'?'MONTHLY':'WEEKLY'; const days=freq==='WEEKLY'&&S.tdays.length?S.tdays.slice().sort():[1];
  const sched={freq,days,time:S.ttime}; const sg=JSON.stringify(sched);
  if(S.wiz&&S.step>=3&&NR.sig!==sg&&NR.pending!==sg){ NR.pending=sg; api.post('/tasks/next-run',sched).then(r=>{ NR.sig=sg; NR.next=r.nextRunAt; NR.tz=r.timezone; }).catch(()=>{}).finally(()=>{ if(NR.pending===sg) NR.pending=null; self.setState({}); }); }
  const create=async()=>{ if(S.busy) return; set({busy:true});
   const loc=[S.tcity.trim(),S.tcountry].filter(Boolean).join(', '); const tg=S.ttag.trim(); const scope={...(S.tfilter?{tag:S.tfilter}:{}),...(S.tcol?{collectionId:S.tcol}:{})};
   const config=code==='LEAD'?{query:S.tq.trim(),location:loc,maxResults:S.tmax,...(tg?{tag:tg}:{})}:isPipe?{limit:lim,country:S.tcc,steps:S.tsteps.map(type=>({type})),...(hasLead?{query:S.tq.trim(),location:loc,maxResults:S.tmax,...(tg?{tag:tg}:{})}:scope)}:{limit:lim,country:S.tcc,...scope};
   const nm=S.tname.trim()||T[0]+(hasLead&&S.tq.trim()?' · '+S.tq.trim():S.tfilter?' · '+S.tfilter:'');
   try{ const r=await api.post('/tasks',{name:nm,type:code,config,budget,sched,runNow:S.runNow&&freq!=='NOW'}); set({sel:r.task.id,wiz:false,step:1,tname:'',tq:'',qTouched:false,busy:false,budgetTouched:false,runNow:false,tab:'Tasks'}); sToast(self,(r.started?'Task created and started. Watch it live below.':'Task created and scheduled')+(r.warning?' '+r.warning:'')); TK.loaded=false; reload(); }catch(e){ set({busy:false}); sToast(self,e.message); } };
  const fld=(k)=>({[k]:S[k],['set_'+k]:(e)=>set({[k]:(e.target.type==='checkbox'?e.target.checked:(e.target.type==='range'?Number(e.target.value):e.target.value))})});
  const recent=TK.runs.filter(r=>r.status!=='RUNNING'); const ok=recent.filter(r=>r.status==='DONE').length;
  return Object.assign({},fld('tname'),fld('tq'),fld('tcountry'),fld('tcity'),fld('tmax'),fld('tlimit'),fld('tcol'),fld('ttag'),fld('tfilter'),fld('tcc'),fld('ttime'),fld('tstop'),{tbudget:budget,set_tbudget:(e)=>set({tbudget:e.target.value,budgetTouched:true}),runNow:S.runNow,set_runNow:(e)=>set({runNow:e.target.checked}),
   kpis:[{l:'Running now',v:String(running),s:'in this app',col:'#ff9a66'},{l:'Scheduled',v:String(tasks.filter(t=>t.status==='Scheduled'||t.status==='Failed'&&!t.paused).length),s:(()=>{ const n=tasks.filter(t=>!t.paused&&t.nextRunAt).map(t=>new Date(t.nextRunAt)).sort((a,b)=>a-b)[0]; return n?'next run '+when(n):'nothing scheduled'; })(),col:'#ffc09a'},{l:'Credits budgeted',v:fmt(tasks.filter(t=>!t.paused).reduce((a,t)=>a+t.budget,0)),s:'per run, active tasks',col:'#E6A44B'},{l:'Success rate',v:recent.length?Math.round(ok/recent.length*100)+'%':'—',s:recent.length+' recent runs',col:'#36C98F'}],
   tabs:[['Tasks',tasks.length],['Run history',TK.runs.length]].map(t=>({label:t[0],n:t[1],on:S.tab===t[0],col:S.tab===t[0]?'#f7f3f0':'#9a8f88',bd:S.tab===t[0]?'#ff7f45':'transparent',pick:()=>set({tab:t[0]})})),tabTasks:S.tab==='Tasks',tabHistory:S.tab==='Run history',
   tasks:rows,noTasks:rows.length===0,history:TK.runs.map(r=>{ const bad=r.status==='FAILED'; return {name:r.task.name,at:when(r.startedAt),dur:dur(r.startedAt,r.finishedAt),res:resText(r),cr:fmt(r.spent),out:r.status==='RUNNING'?'Running':bad?'Failed':'Completed',bg:bad?'rgba(240,100,107,.14)':'rgba(54,201,143,.12)',col:bad?'#f58a90':'#5fd6a8'}; }),
   logName:cur?cur.name:'',log:log,copyLog:()=>{ navigator.clipboard&&navigator.clipboard.writeText(log.map(l=>l.t+' '+l.lv+' '+l.m).join('\n')); sToast(self,'Log copied'); },
   wizOpen:S.wiz,openWiz:()=>set({wiz:true,step:1}),closeWiz:()=>set({wiz:false}),stepNo:S.step,stepName:names[S.step-1],stepBars:[1,2,3,4].map(n=>({bg:n<=S.step?'#f2682a':'#211b19'})),s1:S1,s2:S2,s3:S3,s4:S4,
   types:TYPES.map((t,i)=>({l:t[0],d:t[1],on:S.ttype===i,bg:S.ttype===i?'#25150d':'#0e0c0b',bd:S.ttype===i?'#f2682a':'#2d2421',rb:S.ttype===i?'#ff7f45':'#46372f',rd:S.ttype===i?'#ff7f45':'transparent',pick:()=>set({ttype:i})})),
   qBad:qBad,qBd:qBad?'#F0646B':'#2d2421',isLead:hasLead,isList:!hasLead&&!isPipe,isPipe:isPipe,isNow:freq==='NOW',needsCountry:code==='SEO'||code==='GEO'||code==='ADS'||isPipe,tagOpts:(TK.tags||[]).map(t=>({tag:t.tag,n:t.leads})),listLabel:isPipe?'Run on leads tagged':'Work on leads tagged',
   pipeSteps:STEP_ORDER.map(([k,l])=>({label:l,on:S.tsteps.includes(k),toggle:()=>{ const on=S.tsteps.includes(k); const nx=STEP_ORDER.map(x=>x[0]).filter(x=>x===k?!on:S.tsteps.includes(x)); if(nx.length) set({tsteps:nx}); }})),pipeNote:S.tsteps.includes('LEAD')?'The leads it finds are tagged automatically, and the steps after it work on just those leads.':'Pick the tag or collection these steps should work on.',colOpts:(TK.cols||[]).map(c=>({id:c.id,name:c.name,n:c._count.leads})),
   isWeekly:freq==='WEEKLY',freqNote:freq==='DAILY'?'Runs every day.':freq==='MONTHLY'?'Runs on the 1st of every month.':'Runs once, at the next time the clock reaches the time below.',
   dayBtns:[1,2,3,4,5,6,0].map(d=>{ const on=S.tdays.includes(d); return {n:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d],on,bg:on?'#3a2418':'transparent',col:on?'#f7f3f0':'#9a8f88',bd:on?'#f2682a':'#2d2421',pick:()=>set({tdays:on?(S.tdays.length>1?S.tdays.filter(x=>x!==d):S.tdays):S.tdays.concat(d)})}; }),
   tzName:NR.tz||'server time zone',nextText:NR.sig===sg&&NR.next?'First run: '+new Date(NR.next).toLocaleString([], {weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+'.':'',
   freqs:['Run now','Once','Daily','Weekly','Monthly'].map(f=>({l:f,on:S.freq===f,bg:S.freq===f?'#3a2418':'transparent',col:S.freq===f?'#f7f3f0':'#9a8f88',pick:()=>set({freq:f})})),
   review:[['Task',S.tname.trim()||T[0]],['Type',T[0]+(isPipe?' · '+S.tsteps.map(k=>STEP_ORDER.find(x=>x[0]===k)[1]).join(' → '):'')],['Targets',hasLead?(S.tq||'—')+' · '+(S.tcity||S.tcountry)+(S.ttag.trim()?' · tag “'+S.ttag.trim()+'”':''):(S.tfilter?'Leads tagged “'+S.tfilter+'”':'All leads')+(S.tcol?' in “'+((TK.cols||[]).find(c=>c.id===S.tcol)||{}).name+'”':'')],[code==='LEAD'?'Results per run':'Leads per step',fmt(code==='LEAD'?S.tmax:lim)],['Schedule',freq==='NOW'?'Run once, right now':schedText({freq,days,time:S.ttime})+(NR.sig===sg&&NR.next?' · first run '+when(NR.next):'')+(S.runNow?' · and run immediately':'')],['Credit budget',fmt(budget)+' · hard stop per run']].map(r=>({k:r[0],v:r[1]})),estCost:fmt(est),
   backOp:S.step===1?0.4:1,back:()=>S.step>1&&set({step:S.step-1}),nextLabel:S.step===4?(S.busy?'Creating…':'Create task'):'Continue',
   next:()=>{ if(S.step===2&&!S.tq.trim()&&hasLead){ set({qTouched:true}); return; } if(S.step===4) create(); else set({step:S.step+1}); }}); }};

const Component = pageComponent(PAGE);

const renderMain = (v) => (
  <>
    <div style={{ position: "absolute", left: "0", right: "0", top: "0", height: "360px", background: "radial-gradient(55% 100% at 62% 0%,rgba(242,104,42,.075),transparent 70%)", pointerEvents: "none" }} />
    <div style={{ position: "relative", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "640px" }}>
        <h1 className="h1">{"Tasks & Schedules"}</h1>
        <div className="sub" style={{ fontSize: "13.5px" }}>Automate discovery, audits and ad scans, with a credit budget on every run.</div>
      </div>
      <button
        onClick={v.openWiz}
        className="pri"
        style={{ height: "36px", padding: "0 14px", borderRadius: "8px", fontSize: "13px", fontWeight: "500", display: "flex", alignItems: "center", gap: "7px" }}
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
          <use href="#i-plus" />
        </svg>
        {" New task"}
      </button>
    </div>
    <section
      aria-label="Summary"
      style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: "12px" }}
    >
      {(v.kpis || []).map((k, i1) => (
        <div key={i1} className="card" style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: "6px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#9a8f88", fontSize: "12.5px" }}>
            <span style={{ display: "flex", color: k.col }}>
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
                <use href="#i-zap" />
              </svg>
            </span>
            {k.l}
          </div>
          <div className="mono" style={{ fontSize: "26px", fontWeight: "500" }}>{k.v}</div>
          <div className="sub" style={{ fontSize: "12px" }}>{k.s}</div>
        </div>
      ))}
    </section>
    <div style={{ position: "relative", display: "flex", gap: "16px", alignItems: "flex-start", flexWrap: "wrap" }}>
      <section className="card" style={{ flex: "1 1 640px", minWidth: "0", overflow: "hidden" }}>
        <div role="tablist" style={{ display: "flex", gap: "2px", padding: "0 12px", borderBottom: "1px solid #2d2421" }}>
          {(v.tabs || []).map((t, i1) => (
            <button
              key={i1}
              role="tab"
              aria-selected={t.on}
              onClick={t.pick}
              className="tab"
              style={{ color: t.col, borderBottom: `2px solid ${t.bd}` }}
            >
              {t.label}{" "}
              <span className="mono" style={{ fontSize: "11px", opacity: ".7" }}>{t.n}</span>
            </button>
          ))}
        </div>
        {v.tabTasks ? (
          <div className="ovf">
            <table className="t" style={{ minWidth: "640px" }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "36%" }}>Task</th>
                  <th scope="col" style={{ width: "14%" }}>Status</th>
                  <th scope="col" style={{ width: "18%" }}>Credits</th>
                  <th scope="col" style={{ width: "18%" }}>Next run</th>
                  <th scope="col" style={{ width: "14%" }}>
                    <br />
                  </th>
                </tr>
              </thead>
              <tbody>
                {(v.tasks || []).map((r, i1) => (
                  <tr key={i1} className="trh" style={{ background: r.bg }}>
                    <td>
                      <button
                        onClick={r.pick}
                        style={{ display: "flex", alignItems: "center", gap: "10px", textAlign: "left", minWidth: "0" }}
                      >
                        <span style={{ width: "30px", height: "30px", borderRadius: "8px", flex: "none", display: "flex", alignItems: "center", justifyContent: "center", background: "#1e1816", border: "1px solid #352a26", color: "#b8aea8" }}>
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
                            <use href="#i-clock" />
                          </svg>
                        </span>
                        <span style={{ display: "flex", flexDirection: "column", minWidth: "0" }}>
                          <span style={{ fontSize: "13.5px", fontWeight: "500", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {r.name}
                          </span>
                          <span className="sub" style={{ fontSize: "11.5px", whiteSpace: "nowrap" }}>{r.type}{" · "}{r.sched}</span>
                          {r.live ? (<span className="mono" style={{ fontSize: "11.5px", color: "#ffae85", whiteSpace: "nowrap" }}>{r.live}</span>) : null}
                        </span>
                      </button>
                    </td>
                    <td>
                      <span className="pill" style={{ background: r.stBg, color: r.stCol }}>
                        <span className="dot" style={{ background: r.stCol }} />
                        {r.status}
                      </span>
                    </td>
                    <td>
                      <span style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                        <span className="mono" style={{ fontSize: "12px" }}>
                          {r.used}{" "}
                          <span style={{ color: "#9a8f88" }}>{"/ "}{r.budget}</span>
                        </span>
                        <span style={{ height: "3px", borderRadius: "2px", background: "#211b19", overflow: "hidden", width: "90px" }}>
                          <span style={{ display: "block", height: "100%", width: `${r.pct}%`, background: r.stCol }} />
                        </span>
                      </span>
                    </td>
                    <td className="mono" style={{ color: "#b8aea8", fontSize: "12px", whiteSpace: "nowrap" }}>{r.next}</td>
                    <td>
                      <span style={{ display: "flex", gap: "4px", justifyContent: "flex-end" }}>
                        <button aria-label={r.toggleLabel} title={r.toggleLabel} onClick={r.toggle} className="ib">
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
                            <use href="#i-pause" />
                          </svg>
                        </button>
                        {r.running ? (<button aria-label="Stop task" title="Stop task" onClick={r.stop} className="ib" style={{ color: "#f58a90", fontSize: "11px", width: "auto", padding: "0 8px" }}>Stop</button>) : null}
                        <button aria-label="Run now" title="Run now" onClick={r.run} className="ib">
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
                            <use href="#i-play" />
                          </svg>
                        </button>
                        <button aria-label="Delete task" title="Delete task" onClick={r.remove} className="ib">
                          <svg className="i" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <use href="#i-trash" />
                          </svg>
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {v.noTasks ? (
              <div style={{ padding: "44px 20px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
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
                    <use href="#i-clock" />
                  </svg>
                </span>
                <div style={{ fontSize: "14px" }}>No tasks yet</div>
                <div className="sub">Create a task to run searches or audits on a schedule.</div>
                <button onClick={v.openWiz} className="btn" style={{ marginTop: "6px" }}>New task</button>
              </div>
            ) : null}
          </div>
        ) : null}
        {v.tabHistory ? (
          <div className="ovf">
            <table className="t" style={{ minWidth: "720px" }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "30%" }}>Run</th>
                  <th scope="col" style={{ width: "14%" }}>Started</th>
                  <th scope="col" style={{ width: "12%" }}>Duration</th>
                  <th scope="col" style={{ width: "16%" }}>Result</th>
                  <th scope="col" style={{ width: "12%" }}>Credits</th>
                  <th scope="col" style={{ width: "16%" }}>Outcome</th>
                </tr>
              </thead>
              <tbody>
                {(v.history || []).map((h, i1) => (
                  <tr key={i1} className="trh">
                    <td style={{ fontWeight: "500" }}>{h.name}</td>
                    <td className="mono" style={{ color: "#b8aea8", fontSize: "12.5px" }}>{h.at}</td>
                    <td className="mono" style={{ fontSize: "12.5px" }}>{h.dur}</td>
                    <td style={{ color: "#b8aea8" }}>{h.res}</td>
                    <td className="mono" style={{ fontSize: "12.5px" }}>{h.cr}</td>
                    <td>
                      <span className="pill" style={{ background: h.bg, color: h.col }}>
                        <span className="dot" style={{ background: h.col }} />
                        {h.out}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
      <aside
        className="card"
        aria-label="Execution log"
        style={{ flex: "0 1 380px", minWidth: "300px", overflow: "hidden", display: "flex", flexDirection: "column" }}
      >
        <div style={{ padding: "14px 16px", borderBottom: "1px solid #2d2421", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
          <div style={{ minWidth: "0" }}>
            <h2 className="h2">Execution log</h2>
            <div className="sub" style={{ fontSize: "12px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {v.logName}
            </div>
          </div>
          <button onClick={v.copyLog} className="ib" aria-label="Copy log">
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
              <use href="#i-copy" />
            </svg>
          </button>
        </div>
        <div
          className="mono"
          style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: "6px", fontSize: "12px", lineHeight: "1.5", maxHeight: "420px", overflow: "auto", background: "#0C0E12" }}
        >
          {(v.log || []).map((l, i1) => (
            <div key={i1} style={{ display: "flex", gap: "10px" }}>
              <span style={{ color: "#6e625c", flex: "none" }}>{l.t}</span>
              <span style={{ color: l.col, flex: "none", width: "34px" }}>{l.lv}</span>
              <span style={{ color: "#d2c9c3" }}>{l.m}</span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  </>
);

const renderOverlays = (v) => (
  <>
    {v.wizOpen ? (
      <>
        <div
          onClick={v.closeWiz}
          style={{ position: "fixed", inset: "0", background: "rgba(8,6,5,.62)", zIndex: "70", animation: "fd .2s ease-out" }}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="New task"
          style={{ position: "fixed", left: "50%", top: "50%", transform: "translate(-50%,-50%)", width: "min(620px,calc(100vw - 32px))", maxHeight: "calc(100vh - 48px)", overflow: "auto", background: "#141010", border: "1px solid #352a26", borderRadius: "14px", zIndex: "80", boxShadow: "0 30px 80px rgba(0,0,0,.65)", animation: "pop .18s ease-out" }}
        >
          <div style={{ padding: "18px 20px 14px", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <h2 className="h2" style={{ fontSize: "18px" }}>New task</h2>
              <div className="sub" style={{ marginTop: "3px" }}>{"Step "}{v.stepNo}{" of 4 · "}{v.stepName}</div>
            </div>
            <button aria-label="Close" onClick={v.closeWiz} className="ib">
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
          <div style={{ display: "flex", gap: "6px", padding: "0 20px 16px" }}>
            {(v.stepBars || []).map((b, i1) => (
              <span key={i1} style={{ flex: "1", height: "3px", borderRadius: "2px", background: b.bg }} />
            ))}
          </div>
          <div style={{ padding: "4px 20px 20px", display: "flex", flexDirection: "column", gap: "14px", borderTop: "1px solid #211b19", paddingTop: "18px" }}>
            {v.s1 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {(v.types || []).map((ty, i1) => (
                  <button
                    key={i1}
                    role="radio"
                    aria-checked={ty.on}
                    onClick={ty.pick}
                    style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 14px", borderRadius: "10px", background: ty.bg, border: `1px solid ${ty.bd}`, textAlign: "left" }}
                  >
                    <span style={{ width: "32px", height: "32px", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center", background: "#1e1816", border: "1px solid #352a26", color: "#ff9a66" }}>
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
                        <use href="#i-target" />
                      </svg>
                    </span>
                    <span style={{ flex: "1", display: "flex", flexDirection: "column" }}>
                      <span style={{ fontSize: "13.5px", fontWeight: "500" }}>{ty.l}</span>
                      <span className="sub" style={{ fontSize: "12px" }}>{ty.d}</span>
                    </span>
                    <span style={{ width: "16px", height: "16px", borderRadius: "50%", border: `1px solid ${ty.rb}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: ty.rd }} />
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
            {v.s2 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <label className="lbl">
                  Task name
                  <input className="fld" value={v.tname} onChange={v.set_tname} placeholder="e.g. Weekly London agencies" />
                </label>
                {v.isLead ? (
                  <>
                <label className="lbl">
                  Industry or keyword
                  <input
                    className="fld"
                    value={v.tq}
                    onChange={v.set_tq}
                    placeholder="e.g. dental practices"
                    aria-invalid={v.qBad}
                    style={{ borderColor: v.qBd }}
                  />
                  {v.qBad ? (
                    <span style={{ color: "#f58a90", fontSize: "12px" }}>Enter a keyword to search for.</span>
                  ) : null}
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                  <label className="lbl">
                    Country
                    <span className="sw">
                      <select className="fld" value={v.tcountry} onChange={v.set_tcountry}><CountryOptions /></select>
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
                  <label className="lbl">
                    City or region
                    <input className="fld" value={v.tcity} onChange={v.set_tcity} placeholder="Any" />
                  </label>
                </div>
                <div className="lbl">
                  <span style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Results per run</span>
                    <span className="mono" style={{ color: "#f7f3f0" }}>{v.tmax}</span>
                  </span>
                  <input
                    type="range"
                    min="50"
                    max="10000"
                    step="50"
                    value={v.tmax}
                    onChange={v.set_tmax}
                    aria-label="Results per run"
                  />
                </div>
                <label className="lbl">
                  Tag for these leads
                  <input className="fld" value={v.ttag} onChange={v.set_ttag} list="tag-list" placeholder={v.isPipe ? "defaults to the task name" : "e.g. chicago-dental"} />
                  <span className="sub" style={{ fontSize: "12px" }}>Every lead found gets this tag. Later tasks (audit, SEO, GEO, jobs, sales, ads) can work on just this tag.</span>
                </label>
                  </>
                ) : null}
                {v.isPipe ? (
                  <div className="lbl" role="group" aria-label="Pipeline steps">
                    Steps, in order
                    <span style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      {(v.pipeSteps || []).map((st, k) => (
                        <label key={st.label} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                          <input type="checkbox" className="chk" checked={st.on} onChange={st.toggle} />
                          <span className="mono" style={{ color: "#9a8f88", fontSize: "11px" }}>{k + 1}</span>
                          {st.label}
                        </label>
                      ))}
                    </span>
                    <span className="sub" style={{ fontSize: "12px" }}>{v.pipeNote}</span>
                  </div>
                ) : null}
                {v.isList || (v.isPipe && !v.isLead) ? (
                  <>
                    <label className="lbl">
                      {v.listLabel}
                      <span className="sw">
                        <select className="fld" value={v.tfilter} onChange={v.set_tfilter} aria-label="Tag">
                          <option value="">Any lead (no tag filter)</option>
                          {(v.tagOpts || []).map((t) => (<option key={t.tag} value={t.tag}>{t.tag} ({t.n})</option>))}
                        </select>
                      </span>
                    </label>
                    <label className="lbl">
                      And in collection
                      <span className="sw">
                        <select className="fld" value={v.tcol} onChange={v.set_tcol} aria-label="Collection">
                          <option value="">Any collection</option>
                          {(v.colOpts || []).map((c) => (<option key={c.id} value={c.id}>{c.name} ({c.n})</option>))}
                        </select>
                      </span>
                    </label>
                  </>
                ) : null}
                {v.isList || v.isPipe ? (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                    <label className="lbl">
                      Leads per {v.isPipe ? "step" : "run"} (up to 10,000)
                      <input className="fld" type="number" min="1" max="10000" step="1" value={v.tlimit} onChange={v.set_tlimit} aria-label="Leads per run" />
                    </label>
                    {v.needsCountry ? (
                      <label className="lbl">
                        Market (2-letter country)
                        <input className="fld" value={v.tcc} maxLength={2} onChange={v.set_tcc} placeholder="us" />
                      </label>
                    ) : <span />}
                  </div>
                ) : null}
                {v.isList || v.isPipe ? (
                  <span className="sub" style={{ fontSize: "12px" }}>Leads that already have this result are skipped, so a task never pays twice for the same lead. Best-scoring leads go first.</span>
                ) : null}
                <datalist id="tag-list">{(v.tagOpts || []).map((t) => (<option key={t.tag} value={t.tag} />))}</datalist>
              </div>
            ) : null}
            {v.s3 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div className="seg" role="radiogroup" aria-label="Frequency" style={{ alignSelf: "flex-start" }}>
                  {(v.freqs || []).map((f, i1) => (
                    <button key={i1} role="radio" aria-checked={f.on} onClick={f.pick} style={{ background: f.bg, color: f.col }}>{f.l}</button>
                  ))}
                </div>
                {v.isNow ? (
                  <div className="sub" style={{ fontSize: "13px" }}>Starts the moment you create it, runs once, and does not repeat. Progress and credits show live on the Tasks page.</div>
                ) : null}
                {!v.isNow && v.isWeekly ? (
                  <div className="lbl" role="group" aria-label="Days of the week">
                    Run on
                    <span style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      {(v.dayBtns || []).map((d) => (
                        <button key={d.n} type="button" aria-pressed={d.on} onClick={d.pick} className="btn" style={{ height: "30px", padding: "0 10px", fontSize: "12.5px", background: d.bg, color: d.col, borderColor: d.bd }}>{d.n}</button>
                      ))}
                    </span>
                  </div>
                ) : null}
                {!v.isNow && !v.isWeekly ? (
                  <div className="sub" style={{ fontSize: "13px" }}>{v.freqNote}</div>
                ) : null}
                {!v.isNow ? (
                <label className="lbl">
                  Time
                  <input className="fld" type="time" value={v.ttime} onChange={v.set_ttime} style={{ colorScheme: "dark" }} />
                  <span className="sub" style={{ fontSize: "12px" }}>Server time ({v.tzName}). {v.nextText}</span>
                </label>
                ) : null}
                {!v.isNow ? (
                  <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                    <input type="checkbox" className="chk" checked={v.runNow} onChange={v.set_runNow} />
                    Also run it once right now
                  </label>
                ) : null}
                <label className="lbl">
                  Credit budget per run
                  <input className="fld" type="number" min="100" step="100" value={v.tbudget} onChange={v.set_tbudget} />
                </label>
                <div className="sub" style={{ fontSize: "12px" }}>The budget is always a hard stop: a run ends as soon as the next call would exceed it.</div>
              </div>
            ) : null}
            {v.s4 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ border: "1px solid #2d2421", borderRadius: "10px", overflow: "hidden" }}>
                  {(v.review || []).map((r, i1) => (
                    <div
                      key={i1}
                      style={{ display: "flex", justifyContent: "space-between", gap: "16px", padding: "10px 14px", borderBottom: "1px solid #211b19", fontSize: "13px" }}
                    >
                      <span style={{ color: "#9a8f88" }}>{r.k}</span>
                      <span style={{ textAlign: "right" }}>{r.v}</span>
                    </div>
                  ))}
                </div>
                <div style={{ padding: "12px 14px", borderRadius: "10px", background: "#0e0c0b", border: "1px solid #211b19", display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ fontSize: "12.5px", color: "#b8aea8" }}>Estimated cost per run</span>
                  <span className="mono" style={{ fontSize: "18px" }}>
                    {v.estCost}{" "}
                    <span style={{ fontSize: "12px", color: "#9a8f88" }}>credits</span>
                  </span>
                </div>
              </div>
            ) : null}
          </div>
          <div style={{ padding: "14px 20px", borderTop: "1px solid #2d2421", display: "flex", justifyContent: "space-between", gap: "10px" }}>
            <button onClick={v.back} className="btn" style={{ opacity: v.backOp }}>Back</button>
            <button
              onClick={v.next}
              className="pri"
              style={{ height: "34px", padding: "0 16px", borderRadius: "8px", fontSize: "13px", fontWeight: "500" }}
            >
              {v.nextLabel}
            </button>
          </div>
        </div>
      </>
    ) : null}
  </>
);

export default createPage(Component, renderMain, renderOverlays);
