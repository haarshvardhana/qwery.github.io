const $ = id => document.getElementById(id);
const PD_STORE='reharsh-pandas-progress-v1';
const setStatus = (...args) => window.setStatus(...args);
const empty=()=>({submissions:[],runs:[],drafts:{},notes:{},bookmarks:[],completed:[],hints:{},solutions:{},review:[]});
let bank=[],lessons=[],active=null,activeLesson=null,progress=load(),py=null,loading=null,shuffle=false,questionStartedAt=0;
function load(){try{return {...empty(),...JSON.parse(localStorage.getItem(PD_STORE)||'{}')}}catch{return empty()}}
function save(){localStorage.setItem(PD_STORE,JSON.stringify(progress));renderMetrics();renderList();document.dispatchEvent(new CustomEvent('reharsh:pandas-progress'))}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function solved(id){return progress.submissions.some(x=>x.id===id&&x.accepted)}
function attempts(id){return progress.submissions.filter(x=>x.id===id)}
function renderMetrics(){let accepted=progress.submissions.filter(x=>x.accepted).length,attempted=new Set(progress.submissions.map(x=>x.id)).size;$('pd-solved').textContent=`${bank.filter(q=>solved(q.id)).length}/${bank.length}`;$('pd-solved-metric').textContent=bank.filter(q=>solved(q.id)).length;$('pd-attempted').textContent=attempted;$('pd-submissions').textContent=progress.submissions.length;$('pd-accuracy').textContent=(progress.submissions.length?Math.round(accepted/progress.submissions.length*100):0)+'%';$('pd-lessons-done').textContent=`${progress.completed.length}/30`}
function renderList(){if(!bank.length)return;let list=bank.slice(),topic=$('pd-topic').value,level=$('pd-level').value,status=$('pd-status').value,term=$('pd-search').value.toLowerCase();if(topic!=='all')list=list.filter(q=>q.topic===topic);if(level!=='all')list=list.filter(q=>q.difficulty===level);if(status==='solved')list=list.filter(q=>solved(q.id));if(status==='unsolved')list=list.filter(q=>!solved(q.id));if(status==='bookmarked')list=list.filter(q=>progress.bookmarks.includes(q.id));if(status==='review')list=list.filter(q=>(progress.review||[]).includes(q.id));if(term)list=list.filter(q=>(q.title+' '+q.prompt+' '+q.topic).toLowerCase().includes(term));if(shuffle)list.sort((a,b)=>a._shuffle-b._shuffle);$('pd-count').textContent=list.length;$('pd-question-list').innerHTML=list.map(q=>`<div class="question-item ${String(active?.id)===String(q.id)?'active':''}" data-pdid="${q.id}" role="button" tabindex="0" aria-current="${String(active?.id)===String(q.id)?'true':'false'}"><span class="q-mark">${solved(q.id)?'✓':''}${progress.bookmarks.includes(q.id)?' ★':''}</span><div class="q-title">${String(q.id).padStart(3,'0')} · ${esc(q.title)}</div><small>${esc(q.topic)} · ${q.difficulty} · ${attempts(q.id).length} submissions</small></div>`).join('')||'<div class="empty-state">No questions match these filters.</div>';const listRoot=$('pd-question-list');if(listRoot&&!listRoot.dataset.bound){listRoot.dataset.bound='1';listRoot.addEventListener('click',e=>{const item=e.target.closest('[data-pdid]');if(!item||!listRoot.contains(item))return;const id=Number(item.dataset.pdid);if(Number.isFinite(id))openQuestion(id);});listRoot.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const item=e.target.closest('[data-pdid]');if(!item)return;e.preventDefault();openQuestion(Number(item.dataset.pdid));});}}
function openQuestion(id){
  active=bank.find(q=>String(q.id)===String(id));if(!active)return false;id=active.id;questionStartedAt=Date.now();
  $('pd-current-topic').textContent=active.topic;$('pd-current-level').textContent=active.difficulty;$('pd-number').textContent='QUESTION '+String(active.id).padStart(3,'0');$('pd-title').textContent=active.title;$('pd-prompt').textContent=active.prompt;
  $('pd-editor').value=progress.drafts[id]??active.starter;
  if($('pd-note'))$('pd-note').value=progress.notes[id]||'';
  $('pd-output').hidden=true;$('pd-hint-box').hidden=true;if($('pd-solution-box'))$('pd-solution-box').hidden=true;if($('pd-solution'))$('pd-solution').textContent='Show solution';
  $('pd-bookmark').textContent=progress.bookmarks.includes(id)?'★ Bookmarked':'☆ Bookmark';
  $('pd-review').textContent=(progress.review||[]).includes(id)?'✓ In revision':'＋ Revision';
  renderExpected();renderList();return true;
}
async function loadRuntime(){
  if(py)return py;
  if(loading)return loading;
  loading=(async()=>{
    setStatus('Loading Python runtime… first use requires internet', 'loading');
    if(!window.loadPyodide){
      await new Promise((resolve,reject)=>{
        const s=document.createElement('script');
        s.src='https://cdn.jsdelivr.net/pyodide/v0.26.2/full/pyodide.js';
        s.onload=resolve;
        s.onerror=()=>reject(new Error('Could not load Python runtime. Check internet access and reload.'));
        document.head.appendChild(s);
      });
    }
    setStatus('Starting Python and installing Pandas…', 'loading');
    py=await window.loadPyodide({indexURL:'https://cdn.jsdelivr.net/pyodide/v0.26.2/full/'});
    await py.loadPackage(['pandas']);
    await py.runPythonAsync(`import pandas as pd, numpy as np, ast, json, io, contextlib
def __rh_exec(code):
    tree = ast.parse(code)
    last = None
    if tree.body and isinstance(tree.body[-1], ast.Expr):
        expr = tree.body.pop()
        ast.fix_missing_locations(tree)
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            exec(compile(tree, "<re-harsh>", "exec"), globals())
            last = eval(compile(ast.Expression(expr.value), "<re-harsh>", "eval"), globals())
        stdout = buf.getvalue()
    else:
        has_result_assignment = any(isinstance(n, ast.Name) and n.id == "result" and isinstance(n.ctx, ast.Store) for n in ast.walk(tree))
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            exec(compile(tree, "<re-harsh>", "exec"), globals())
        stdout = buf.getvalue()
        last = globals().get("result") if has_result_assignment else None
    if last is None:
        return json.dumps({"stdout": stdout, "rows": None})
    if isinstance(last, pd.Series):
        frame = last.to_frame()
    elif isinstance(last, pd.DataFrame):
        frame = last
    else:
        return json.dumps({"stdout": stdout, "rows": None, "value": str(last)})
    rows = json.loads(frame.to_json(orient="records", date_format="iso", double_precision=10))
    return json.dumps({"stdout": stdout, "rows": rows})`);
    setStatus('Preparing 7 Pandas DataFrames…', 'loading');
    const response=await fetch('./data/pandas_sales.json');
    if(!response.ok)throw new Error('Could not load the Pandas practice dataset.');
    const rows=await response.json();
    if(!Array.isArray(rows)||!rows.length)throw new Error('Pandas practice dataset is empty.');
    const countBadge=$('pd-dataset-count');if(countBadge)countBadge.textContent=`sales · ${rows.length} rows`;
    py.globals.set('__sales_json',JSON.stringify(rows));
    await py.runPythonAsync(`import pandas as pd, json
sales = pd.DataFrame(json.loads(__sales_json))
sales['order_date'] = pd.to_datetime(sales['order_date'])
sales['revenue'] = sales['quantity'] * sales['unit_price'] * (1-sales['discount'])
df = sales.copy()
customers = sales[['customer', 'city']].drop_duplicates().reset_index(drop=True)
products = sales[['product', 'category', 'unit_price']].drop_duplicates().reset_index(drop=True)
orders = sales[['order_id', 'customer', 'order_date', 'status']].drop_duplicates().reset_index(drop=True)
order_items = sales[['order_id', 'product', 'quantity', 'unit_price', 'discount', 'revenue']].copy()
returns = sales.loc[sales['status'].eq('Returned'), ['order_id', 'customer', 'product', 'quantity', 'revenue']].reset_index(drop=True)
inventory = sales.groupby(['product', 'category'], as_index=False).agg(units_sold=('quantity', 'sum'), revenue=('revenue', 'sum'))
`);
    const frames=['sales','customers','products','orders','order_items','returns','inventory'];
    for (const name of frames) {
      const count=await py.runPythonAsync(`len(${name})`);
      const badge=$('pd-count-'+name.replaceAll('_','-'));
      if(badge)badge.textContent=`${count} rows loaded`;
    }
    const select=$('pd-dataset-select'); if(select) select.value='sales';
    const frameMeta=JSON.parse(await py.runPythonAsync("json.dumps({name:list(globals()[name].columns) for name in ['sales','customers','products','orders','order_items','returns','inventory']})"));
    window.__RH_PYTHON_FRAMES__=frameMeta;
    window.ReHarshIntelliSense?.setPythonFrames(frameMeta);
    document.dispatchEvent(new CustomEvent('reharsh:python-frames',{detail:frameMeta}));
    setStatus('Python + Pandas ready · '+rows.length+' sales rows · 7 DataFrames loaded', 'ready');
    return py;
  })();
  try{return await loading}catch(e){py=null;loading=null;setStatus('Python setup failed: '+e.message, 'bad');throw e;}
}
function normalizeValue(v){
  if(v===null||v===undefined)return null;
  if(typeof v==='number')return Number.isFinite(v)?Math.round(v*10000)/10000:v;
  if(typeof v==='string'&&/^\d{4}-\d\d-\d\dT/.test(v))return v.slice(0,10);
  return v;
}
function canonicalRows(rows){
  return (rows||[]).map(row=>{
    const out={};Object.keys(row||{}).sort().forEach(k=>out[k]=normalizeValue(row[k]));return out;
  }).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
}
function compareRows(actual,expected){
  const a=canonicalRows(actual),e=canonicalRows(expected);
  if(a.length!==e.length)return {ok:false,reason:`Expected ${e.length} rows but your result returned ${a.length}.`};
  const colsA=Object.keys(a[0]||{}).sort(),colsE=Object.keys(e[0]||{}).sort();
  if(JSON.stringify(colsA)!==JSON.stringify(colsE))return {ok:false,reason:`Column mismatch. Expected: ${colsE.join(', ')}. Your columns: ${colsA.join(', ')}.`};
  for(let i=0;i<a.length;i++)for(const k of colsE){
    const x=a[i][k],y=e[i][k];
    if(typeof x==='number'&&typeof y==='number'){
      if(Math.abs(x-y)>Math.max(1e-6,Math.abs(y)*1e-4))return {ok:false,reason:`Values differ in column "${k}" (row ${i+1}).`};
    }else if(x!==y)return {ok:false,reason:`Values differ in column "${k}" (row ${i+1}).`};
  }
  return {ok:true,reason:'Your result matches the expected DataFrame.'};
}
function showOutput(html){$('pd-output').hidden=false;$('pd-output').innerHTML=html}
function pandasTable(rows){
  if(!Array.isArray(rows)||!rows.length)return '<p class="muted">No rows returned.</p>';
  const cols=[...new Set(rows.flatMap(r=>Object.keys(r||{})))];
  return `<div class="table-wrap"><table class="result-table"><thead><tr>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(0,300).map(row=>`<tr>${cols.map(c=>`<td>${esc(row?.[c]===null?'NULL':row?.[c]===undefined?'':typeof row[c]==='object'?JSON.stringify(row[c]):row[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div><small class="muted">${rows.length} row(s)${rows.length>300?' · first 300 displayed':''}</small>`;
}
function renderExpected(){
  if(!active)return;
  const rows=active.expected||[];
  $('pd-expected-status').textContent=`${rows.length} rows`;
  $('pd-expected-content').innerHTML=pandasTable(rows);
}
async function run(submit){
  if(!active)return;
  window.ReHarshDiagnostics?.clear('python');
  const code=$('pd-editor').value.trim();
  if(!code)return showOutput('<div class="result-message bad">Write some Python first.</div>');
  progress.drafts[active.id]=code;save();
  const started=Date.now();
  try{
    const runtime=await loadRuntime();
    const raw=await runtime.runPythonAsync('__rh_exec('+JSON.stringify(code)+')');
    try {
      const liveFrames=JSON.parse(await runtime.runPythonAsync("json.dumps({k:list(v.columns) for k,v in globals().items() if isinstance(v,pd.DataFrame) and not k.startswith('__')})"));
      window.__RH_PYTHON_FRAMES__=liveFrames;
      window.ReHarshIntelliSense?.setPythonFrames(liveFrames);
    } catch (completionError) { console.debug('Python completion refresh skipped',completionError); }
    const data=JSON.parse(raw), rows=data.rows, expected=active.expected||[];
    const comparable=Array.isArray(rows);
    const comparison=comparable?compareRows(rows,expected):{ok:false,reason:'For Submit, make the final expression return the requested DataFrame or Series. Run supports normal Python expressions and print().'};
    const ok=comparison.ok, elapsed=Math.max(1,Math.round((Date.now()-started)/1000)), qid=active.id;
    const stdout=data.stdout?`<pre class="pd-stdout">${esc(data.stdout)}</pre>`:'';
    const output=comparable?`<div class="pd-result-grid"><section><b>Your output</b>${pandasTable(rows)}</section>${submit?`<section><b>Expected output</b>${pandasTable(expected)}</section>`:''}</div>`:(data.value!==undefined?`<pre class="pd-stdout">${esc(data.value)}</pre>`:'');
    if(!submit){
      progress.runs.push({id:qid,at:new Date().toISOString(),seconds:elapsed,code,success:true});save();
      showOutput(`<div class="result-message good">Code executed successfully${comparable?` · ${rows.length} row(s)`:''}. Run does not count as a submission.</div>${stdout}${output}`);
      return;
    }
    if(!comparable)throw new Error(comparison.reason);
    const previous=progress.submissions.filter(x=>x.id===qid), acceptedBefore=previous.some(x=>x.accepted);
    const record={id:qid,at:new Date().toISOString(),accepted:ok,code,seconds:Math.max(1,Math.round((Date.now()-questionStartedAt)/1000)),attemptNumber:previous.length+1,firstAttempt:previous.length===0};
    progress.submissions.push(record);progress.runs.push({id:qid,at:record.at,seconds:elapsed,code,success:true,submitted:true});
    if(ok&&!acceptedBefore&&!progress.completed.includes(qid))progress.completed.push(qid);
    save();
    showOutput(ok?`<div class="result-message good">✓ ACCEPTED · Your result matches the reference output.</div>${stdout}${output}`:`${window.ReHarshDiagnostics?.renderWrong('python',comparison.reason)||''}<div class="result-message bad">✕ Not accepted · ${esc(comparison.reason)}</div>${stdout}${output}`);
  }catch(e){
    if(!submit){progress.runs.push({id:active.id,at:new Date().toISOString(),seconds:Math.max(1,Math.round((Date.now()-started)/1000)),code,success:false,error:e.message});save();}
    const message=String(e.message||e), line=message.match(/line (\d+)/i);
    showOutput((window.ReHarshDiagnostics?.renderError('python',message)||'')+`<div class="result-message bad"><b>Python couldn't run this code.</b><p>${esc(message.split('\n').slice(-5).join('\n'))}</p>${line?`<small>Check around line ${line[1]} in the editor.</small>`:''}</div>`);
    $('pd-runtime-status').textContent='Python + Pandas ready · fix the code and retry';
  }
}

async function inspectDataset(mode){
  const box=$('pd-inspector');box.hidden=false;box.innerHTML='<span class="muted">Loading dataset details…</span>';
  try{
    const runtime=await loadRuntime();
    const allowed=['sales','customers','products','orders','order_items','returns','inventory'];
    const frame=allowed.includes($('pd-dataset-select')?.value)?$('pd-dataset-select').value:'sales';
    let raw='';
    if(mode==='head')raw=await runtime.runPythonAsync(`${frame}.head(8).to_json(orient='records', date_format='iso')`);
    else if(mode==='columns')raw=await runtime.runPythonAsync(`json.dumps([{'column':c,'dtype':str(${frame}[c].dtype),'non_null':int(${frame}[c].notna().sum())} for c in ${frame}.columns])`);
    else if(mode==='describe')raw=await runtime.runPythonAsync(`${frame}.select_dtypes(include='number').describe().round(2).to_json(orient='index')`);
    else raw=await runtime.runPythonAsync(`json.dumps({'rows':len(${frame}),'columns':len(${frame}.columns),'missing_values':int(${frame}.isna().sum().sum()),'duplicates':int(${frame}.duplicated().sum())})`);
    const data=JSON.parse(raw);
    if(mode==='head')box.innerHTML=`<b>${esc(frame)} · First 8 rows</b>`+pandasTable(data);
    else if(mode==='columns')box.innerHTML=`<b>${esc(frame)} · Columns and data types</b>`+pandasTable(data);
    else if(mode==='describe')box.innerHTML=`<b>${esc(frame)} · Numeric summary</b>`+pandasTable(Object.entries(data).map(([stat,vals])=>({stat,...vals})));
    else box.innerHTML=`<b>${esc(frame)} · Dataset overview</b><div class="pd-dataset-stats">`+Object.entries(data).map(([k,v])=>`<div><small>${esc(k.replaceAll('_',' '))}</small><strong>${esc(v)}</strong></div>`).join('')+'</div>';
  }catch(e){box.innerHTML=`<div class="result-message bad">${esc(e.message||e)}</div>`;}
}
function bindEditorComfort(){
  const editor=$('pd-editor');
  editor.addEventListener('keydown',e=>{
    if((e.key==='Enter'||e.key==='Tab')&&editor.parentElement?.querySelector('.rh-intellisense:not([hidden])'))return;
    if(e.key==='Tab'){e.preventDefault();const start=editor.selectionStart,end=editor.selectionEnd,value=editor.value;
      if(e.shiftKey){const lineStart=value.lastIndexOf('\n',start-1)+1; if(value.slice(lineStart,lineStart+4)==='    '){editor.setRangeText('',lineStart,lineStart+4,'select');}else if(value[lineStart]==='\t'){editor.setRangeText('',lineStart,lineStart+1,'select');}}
      else editor.setRangeText('    ',start,end,'end');
      editor.dispatchEvent(new Event('input'));return;
    }
    if(e.key==='Enter'&&!e.shiftKey){const start=editor.selectionStart,lineStart=editor.value.lastIndexOf('\n',start-1)+1,indent=(editor.value.slice(lineStart,start).match(/^\s*/)||[''])[0];const before=editor.value.slice(lineStart,start).trimEnd();const extra=before.endsWith(':')?'    ':'';e.preventDefault();editor.setRangeText('\n'+indent+extra,start,editor.selectionEnd,'end');editor.dispatchEvent(new Event('input'));}
    if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();run(false);}
  });
  editor.addEventListener('input',()=>{if(active){progress.drafts[active.id]=editor.value;localStorage.setItem(PD_STORE,JSON.stringify(progress));}});
  $('pd-format').onclick=async()=>{const monacoEditor=editor.__monaco||window.ReHarshEditors?.python;if(monacoEditor){try{await monacoEditor.getAction('editor.action.formatDocument').run();return;}catch(err){console.warn('Python formatter unavailable; applying safe whitespace cleanup.',err);}}const cleaned=editor.value.split('\n').map(line=>line.replace(/[ \t]+$/g,'')).join('\n').replace(/\n*$/,'\n');editor.value=cleaned;editor.dispatchEvent(new Event('input',{bubbles:true}));};
  document.querySelectorAll('[data-pd-inspect]').forEach(b=>b.onclick=()=>inspectDataset(b.dataset.pdInspect));
}

function renderAnalytics(){
  const subs=progress.submissions||[],runs=progress.runs||[];
  const solvedIds=new Set(subs.filter(x=>x.accepted).map(x=>x.id));
  const attemptedIds=new Set(subs.map(x=>x.id));
  const accepted=subs.filter(x=>x.accepted).length,wrong=subs.length-accepted;
  const firsts=subs.filter(x=>x.firstAttempt),firstAccepted=firsts.filter(x=>x.accepted).length;
  const solvedQuestions=bank.filter(q=>solvedIds.has(q.id));
  const avgAttempts=solvedQuestions.length?solvedQuestions.reduce((n,q)=>n+subs.filter(x=>x.id===q.id).length,0)/solvedQuestions.length:0;
  const acceptedTimes=solvedQuestions.map(q=>subs.find(x=>x.id===q.id&&x.accepted)?.seconds||0).filter(Boolean);
  const avgTime=acceptedTimes.length?acceptedTimes.reduce((a,b)=>a+b,0)/acceptedTimes.length:0;
  const hintCount=Object.values(progress.hints||{}).reduce((a,b)=>a+b,0),solutionCount=Object.values(progress.solutions||{}).reduce((a,b)=>a+b,0);
  const metrics=[
    ['Questions solved',`${solvedIds.size}/${bank.length}`,'Unique accepted questions'],
    ['Questions attempted',attemptedIds.size,'Distinct questions attempted'],
    ['Question completion',Math.round(solvedIds.size/bank.length*100)+'%','Solved / total question bank'],
    ['Submission accuracy',(subs.length?Math.round(accepted/subs.length*100):0)+'%',`${accepted} accepted / ${subs.length} submissions`],
    ['First-attempt accuracy',(firsts.length?Math.round(firstAccepted/firsts.length*100):0)+'%',`${firstAccepted} first-try accepts / ${firsts.length} attempted`],
    ['Incorrect submissions',wrong,'Answers not accepted'],
    ['Average attempts / solved',avgAttempts?avgAttempts.toFixed(1):'0','Including first attempt'],
    ['Average solve time',avgTime?fmtPdDuration(avgTime):'—','Accepted questions'],
    ['Code runs',runs.length,'Executions, not submissions'],
    ['Hints opened',hintCount,'Across all questions'],
    ['Solutions revealed',solutionCount,'Across all questions'],
    ['Practice streak',`${pdStreak(subs)} days`,'Consecutive days with a submission']
  ];
  $('pd-analytics-metrics').innerHTML=metrics.map(([a,b,c])=>`<article class="metric"><div class="metric-label">${a}</div><strong>${b}</strong><small>${c}</small></article>`).join('');
  const topics=[...new Set(bank.map(q=>q.topic))].sort();
  $('pd-topic-analytics').innerHTML=topics.map(t=>{
    const qs=bank.filter(q=>q.topic===t),qids=qs.map(q=>q.id),ss=subs.filter(s=>qids.includes(s.id)),ok=ss.filter(s=>s.accepted).length,done=qs.filter(q=>solvedIds.has(q.id)).length;
    return `<div><div class="topic-row"><span class="topic-name">${esc(t)}</span><div class="track"><i style="width:${qs.length?done/qs.length*100:0}%"></i></div><strong>${done}/${qs.length}</strong></div><small class="muted">${ss.length?Math.round(ok/ss.length*100):0}% submission accuracy · ${ss.length} submissions</small></div>`;
  }).join('');
  $('pd-difficulty-analytics').innerHTML=['Beginner','Intermediate','Advanced'].map(level=>{
    const qs=bank.filter(q=>q.difficulty===level),done=qs.filter(q=>solvedIds.has(q.id)).length;
    return `<div class="topic-row"><span class="topic-name">${level}</span><div class="track"><i style="width:${qs.length?done/qs.length*100:0}%"></i></div><strong>${done}/${qs.length}</strong></div>`;
  }).join('');
  const weak=bank.map(q=>{const ss=subs.filter(s=>s.id===q.id);return {...q,ss,wrong:ss.filter(s=>!s.accepted).length,solved:solvedIds.has(q.id)}})
    .filter(q=>(q.ss.length&&!q.solved)||(progress.review||[]).includes(q.id))
    .sort((a,b)=>b.wrong-a.wrong||b.ss.length-a.ss.length).slice(0,10);
  $('pd-weak-questions').innerHTML=weak.map(q=>`<div class="activity-entry"><div><b>${String(q.id).padStart(3,'0')} · ${esc(q.title)}</b><small>${esc(q.topic)} · ${q.ss.length} submissions · ${q.wrong} incorrect${(progress.review||[]).includes(q.id)?' · flagged for revision':''}</small></div><button class="small-btn" data-pd-analytics-open="${q.id}">Practise</button></div>`).join('')||'<div class="empty-state">No weak Pandas questions identified yet.</div>';
  document.querySelectorAll('[data-pd-analytics-open]').forEach(b=>b.onclick=()=>{openQuestion(Number(b.dataset.pdAnalyticsOpen));document.querySelector('[data-page="pandas-practice"]')?.click()});
  $('pd-history-count').textContent=`${subs.length} submissions · ${runs.length} runs`;
  $('pd-submission-history').innerHTML=subs.slice().reverse().slice(0,150).map(s=>{const q=bank.find(q=>q.id===s.id);return `<tr><td>${new Date(s.at).toLocaleString()}</td><td>${esc(q?.title||`Question ${s.id}`)}</td><td><span class="result-pill ${s.accepted?'accepted':'wrong'}">${s.accepted?'Accepted':'Incorrect'}</span></td><td>${fmtPdDuration(s.seconds||0)}</td><td>${s.attemptNumber||'—'}</td></tr>`}).join('')||'<tr><td colspan="5">No Pandas submissions yet.</td></tr>';
}
function fmtPdDuration(seconds){const s=Math.max(0,Math.round(seconds||0));return s>=60?`${Math.floor(s/60)}m ${s%60}s`:`${s}s`;}
function pdStreak(subs){
  const days=[...new Set(subs.map(x=>(x.at||'').slice(0,10)).filter(Boolean))].sort().reverse();
  if(!days.length)return 0;
  let streak=0,check=new Date(days[0]+'T00:00:00');
  for(const day of days){const d=new Date(day+'T00:00:00');if(Math.round((check-d)/86400000)===0){streak++;check.setDate(check.getDate()-1)}else if(Math.round((check-d)/86400000)===0)continue;else break;}
  return streak;
}

function renderLessons(){let term=$('pdc-search').value.toLowerCase();let list=lessons.filter(l=>(l.title+' '+l.summary).toLowerCase().includes(term));$('pdc-list').innerHTML=list.map(l=>`<div class="concept-item ${activeLesson?.id===l.id?'active':''}" data-pdlesson="${l.id}"><strong>${esc(l.title)}</strong><small>${l.level} · ${l.duration} min</small><span class="done-mark">${progress.completed.includes(l.id)?'✓':''}</span></div>`).join('');document.querySelectorAll('[data-pdlesson]').forEach(el=>el.onclick=()=>openLesson(+el.dataset.pdlesson))}
function openLesson(id){activeLesson=lessons.find(x=>x.id===id);let l=activeLesson;if(!l)return;let done=progress.completed.includes(id);$('pdc-reader').innerHTML=`<div class="lesson-content"><div class="lesson-topline"><span class="lesson-kicker">${l.level} · ${l.duration} min</span></div><h2 class="lesson-title">${esc(l.title)}</h2><p class="lesson-summary">${esc(l.summary)}</p>${l.sections.map(s=>`<section class="lesson-section"><h3>${esc(s.heading)}</h3>${s.code?`<pre><code>${esc(s.code)}</code></pre>`:`<p>${esc(s.body)}</p>`}</section>`).join('')}<div class="lesson-footer"><button class="btn btn-primary" id="pdc-complete">${done?'✓ Completed · Mark for revision':'Mark lesson complete'}</button></div></div>`;$('pdc-complete').onclick=()=>{if(progress.completed.includes(id))progress.completed=progress.completed.filter(x=>x!==id);else progress.completed.push(id);save();openLesson(id)}}
(async()=>{try{let [q,c,d]=await Promise.all([fetch('./data/pandas_questions.json').then(r=>r.json()),fetch('./data/pandas_concepts.json').then(r=>r.json()),fetch('./data/pandas_sales.json').then(r=>r.json())]);bank=q;lessons=c.lessons;window.__REHARSH_SALES__=d;window.ReHarshPandas={getState:()=>({bank,lessons,progress,solvedCount:bank.filter(q=>solved(q.id)).length,attempted:new Set(progress.submissions.map(x=>x.id)).size,accepted:progress.submissions.filter(x=>x.accepted).length,wrong:progress.submissions.filter(x=>!x.accepted).length,review:progress.review||[],bookmarks:progress.bookmarks||[],submissions:progress.submissions,runs:progress.runs||[],hints:progress.hints||{},solutions:progress.solutions||[],notes:progress.notes||{}}),toggleReview:(id)=>{let a=progress.review||(progress.review=[]);let i=a.indexOf(id);if(i>=0)a.splice(i,1);else a.push(id);save();return i<0},removeReview:(id)=>{progress.review=(progress.review||[]).filter(x=>x!==id);save()},addAllUnsolved:()=>{const a=progress.review||(progress.review=[]);bank.filter(q=>!solved(q.id)).forEach(q=>{if(!a.includes(q.id))a.push(q.id)});save()},openQuestion:(id)=>{openQuestion(id);document.querySelector('[data-page=\"pandas-practice\"]')?.click()},render:()=>{renderMetrics();renderList();renderAnalytics()},renderAnalytics,setProgress:(next)=>{progress={...empty(),...next};save();renderAnalytics()}};document.dispatchEvent(new CustomEvent('reharsh:pandas-ready'));let topics=[...new Set(bank.map(x=>x.topic))].sort();topics.forEach(t=>$('pd-topic').add(new Option(t,t)));['pd-search','pd-topic','pd-level','pd-status'].forEach(id=>$(id).addEventListener(id==='pd-search'?'input':'change',renderList));$('pd-shuffle').onclick=()=>{shuffle=!shuffle;bank.forEach(q=>q._shuffle=Math.random());renderList()};$('pd-run').onclick=()=>run(false);$('pd-submit').onclick=()=>run(true);bindEditorComfort();$('pd-clear').onclick=()=>$('pd-editor').value='';$('pd-solution').onclick=()=>{
  if(!active)return;
  const box=$('pd-solution-box');
  if(!box)return;
  if(!box.hidden){box.hidden=true;$('pd-solution').textContent='Show solution';return;}
  box.hidden=false;
  box.innerHTML=`<div class="solution-panel-head"><b>Reference solution</b><button class="small-btn" id="pd-copy-solution">Copy code</button></div><pre class="solution-code"><code>${esc(active.solution||'# No reference solution supplied for this question.')}</code></pre><p class="muted">${esc(active.explanation||active.hint||'Study the reference code, then try writing it yourself.')}</p><button class="small-btn" id="pd-use-solution">Load solution into editor</button>`;
  $('pd-solution').textContent='Hide solution';
  progress.solutions[active.id]=(progress.solutions[active.id]||0)+1;save();
  $('pd-copy-solution').onclick=()=>navigator.clipboard?.writeText(active.solution||'');
  $('pd-use-solution').onclick=()=>{$('pd-editor').value=active.solution||'';progress.drafts[active.id]=$('pd-editor').value;save()};
};$('pd-hint').onclick=()=>{if(active){$('pd-hint-box').hidden=false;$('pd-hint-box').innerHTML=`<b>Hint</b><p>${esc(active.hint)}</p>`;progress.hints[active.id]=(progress.hints[active.id]||0)+1;save()}};$('pd-next').onclick=()=>{if(!bank.length)return;const index=Math.max(0,bank.findIndex(q=>String(q.id)===String(active?.id)));openQuestion(bank[(index+1)%bank.length].id);};$('pd-bookmark').onclick=()=>{if(!active)return;let i=progress.bookmarks.indexOf(active.id);if(i>=0)progress.bookmarks.splice(i,1);else progress.bookmarks.push(active.id);save();$('pd-bookmark').textContent=i>=0?'☆ Bookmark':'★ Bookmarked'};$('pd-review').onclick=()=>{if(!active)return;let a=progress.review||(progress.review=[]),i=a.indexOf(active.id);if(i>=0)a.splice(i,1);else a.push(active.id);save();$('pd-review').textContent=i>=0?'＋ Revision':'✓ In revision';document.dispatchEvent(new CustomEvent('reharsh:pandas-progress'))};$('pdc-search').addEventListener('input',renderLessons);if($('pd-note'))$('pd-note').addEventListener('input',()=>{if(active){progress.notes[active.id]=$('pd-note').value;save()}});document.querySelectorAll('[data-analytics-tab]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.analyticsTab==='pandas')renderAnalytics()}));renderMetrics();renderList();renderLessons();openQuestion(1);document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.page==='pandas-practice'&&!py)loadRuntime().catch(e=>console.error('Python runtime failed to start',e));}));}catch(e){console.error('Re-Harsh Pandas init failed',e)}})();
