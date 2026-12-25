import { PGlite } from './vendor/pglite/index.js';

const $ = id => document.getElementById(id);
const esc = v => String(v ?? 'NULL').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STORE = 'querylab-progress-v2';
const emptyProgress = () => ({version:2,submissions:[],runs:[],notes:{},bookmarks:[],review:[],drafts:{},hintViews:{},solutionViews:{},theme:'dark'});
let progress = loadProgress(), db, questions=[], conceptLessons=[], current=null, mode='topic', startedAt=null, deferredInstall=null, queryRows=[], queryCols=[];
const CONCEPT_STORE = 'querylab-concepts-v1';
let conceptProgress = loadConceptProgress(), activeConcept = null, conceptLevel = 'All';
function loadConceptProgress(){try{const p=JSON.parse(localStorage.getItem(CONCEPT_STORE)||'{"completed":[]}');return {completed:Array.isArray(p.completed)?p.completed:[]};}catch{return {completed:[]};}}
function saveConceptProgress(){localStorage.setItem(CONCEPT_STORE,JSON.stringify(conceptProgress));}
function loadProgress(){
  try { const raw=JSON.parse(localStorage.getItem(STORE)||'null'); if(raw && raw.version===2) return {...emptyProgress(),...raw}; } catch {}
  // Migrate the previous SQL Practice Hub format without treating Run Query as an answer submission.
  try { const old=JSON.parse(localStorage.getItem('sqlhub-progress')||'null'); if(old){ const p=emptyProgress(); p.notes=old.notes||{};p.bookmarks=old.bookmarks||[];return p; } } catch {}
  return emptyProgress();
}
function save(){localStorage.setItem(STORE,JSON.stringify(progress));}
function toast(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2300);}
function todayKey(d=new Date()){return d.toLocaleDateString('en-CA');}
function fmtDuration(sec){if(!Number.isFinite(sec)||sec<0)return '—';if(sec<60)return `${Math.round(sec)}s`;const m=Math.floor(sec/60),s=Math.round(sec%60);return `${m}m ${s}s`;}
function attemptsFor(id){return progress.submissions.filter(x=>x.id===id);}
function isSolved(id){return attemptsFor(id).some(x=>x.accepted);}
function questionStats(id){const a=attemptsFor(id);return {attempts:a.length,solved:a.some(x=>x.accepted),first:a.length>0&&a[0].accepted,wrong:a.filter(x=>!x.accepted).length,bestTime:a.find(x=>x.accepted)?.seconds||null};}
function allDays(){return [...new Set(progress.submissions.map(x=>x.date))].sort();}
function streakInfo(){
  const days=new Set(allDays()), now=todayKey();let currentStreak=0, d=new Date();
  if(!days.has(now))d.setDate(d.getDate()-1);
  while(days.has(todayKey(d))){currentStreak++;d.setDate(d.getDate()-1);}
  let best=0,run=0,prev=null;for(const k of [...days].sort()){const dt=new Date(k+'T12:00:00');if(prev){const diff=(dt-prev)/86400000;run=diff===1?run+1:1;}else run=1;best=Math.max(best,run);prev=dt;}
  return {current:currentStreak,best};
}
function percent(a,b){return b?Math.round(a/b*100):0;}
function setPage(id){
  document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===id));
  document.querySelectorAll('.nav-item[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===id));
  const names={dashboard:'Overview',practice:'SQL Practice',concepts:'SQL Concepts','pandas-practice':'Pandas Practice','pandas-concepts':'Pandas Concepts',analytics:'Progress analytics',review:'Revision queue',schema:'Database schema',settings:'Backup & settings',suggestions:'Suggestions & feedback'};
  $('page-title').textContent=names[id]||'Overview';
  if(id==='dashboard')renderDashboard();if(id==='analytics')renderAnalytics();if(id==='review')renderReview();if(id==='concepts')renderConceptList();
}
function goPractice(id){setPage('practice');if(id)openQuestion(id);else if(!current&&questions.length)openQuestion(questions[0].id);}
function renderQuestionList(){
  let list=questions.slice(),topic=$('topic-filter').value,level=$('difficulty-filter').value,status=$('status-filter').value,search=$('question-search').value.toLowerCase();
  if(topic!=='all')list=list.filter(q=>q.topic===topic);
  if(level!=='all')list=list.filter(q=>q.difficulty===level);
  if(search)list=list.filter(q=>(q.title+' '+q.prompt+' '+q.topic+' '+(q.tags||[]).join(' ')).toLowerCase().includes(search));
  if(status==='solved')list=list.filter(q=>isSolved(q.id));
  if(status==='unsolved')list=list.filter(q=>!isSolved(q.id));
  if(status==='bookmarked')list=list.filter(q=>progress.bookmarks.includes(q.id));
  if(status==='review')list=list.filter(q=>progress.review.includes(q.id));
  if($('sort-filter').value==='weak')list.sort((a,b)=>{const aa=questionStats(a.id),bb=questionStats(b.id);return (bb.wrong-aa.wrong)||(aa.solved?1:0)-(bb.solved?1:0);});
  if($('sort-filter').value==='attempts')list.sort((a,b)=>questionStats(b.id).attempts-questionStats(a.id).attempts);
  if(mode==='random')list.sort(()=>Math.random()-.5);
  $('question-shown').textContent=list.length;
  $('question-list').innerHTML=list.map(q=>{const st=questionStats(q.id),saved=progress.bookmarks.includes(q.id),rev=progress.review.includes(q.id);return `<div class="question-item ${current?.id===q.id?'active':''}" data-id="${q.id}"><span class="q-mark">${st.solved?'✓':rev?'↻':''}${saved?' ★':''}</span><div class="q-title">${String(q.id).padStart(3,'0')} · ${esc(q.title)}</div><small>${esc(q.topic)} · ${esc(q.difficulty)} · ${st.attempts} submissions</small></div>`}).join('')||'<div class="empty-state">No questions match these filters.</div>';
  document.querySelectorAll('.question-item').forEach(el=>el.onclick=()=>openQuestion(Number(el.dataset.id)));
}
function openQuestion(id){
  current=questions.find(q=>q.id===id);if(!current)return;startedAt=Date.now();
  $('empty-work').hidden=true;$('question-work').hidden=false;
  $('current-topic').textContent=current.topic;$('current-level').textContent=current.difficulty;$('current-time').textContent=`~${current.estimated_minutes||10} min`;
  $('question-number').textContent=`QUESTION ${String(current.id).padStart(3,'0')} / ${questions.length}`;
  $('current-title').textContent=current.title;$('current-prompt').textContent=current.prompt;$('current-schema').textContent=current.schema||'See Database schema.';
  $('sql-editor').value=progress.drafts[current.id]??'';
  $('question-note').value=progress.notes[current.id]||'';
  $('mark-review').checked=progress.review.includes(current.id);
  $('bookmark-btn').textContent=progress.bookmarks.includes(id)?'★ Bookmarked':'☆ Bookmark';
  $('bookmark-btn').classList.toggle('selected',progress.bookmarks.includes(id));
  $('review-btn').textContent=progress.review.includes(id)?'✓ In revision':'＋ Revision';
  $('hint-box').hidden=true;$('solution-box').hidden=true;$('query-result').hidden=true;$('hint-used').textContent=progress.hintViews[id]?`(${progress.hintViews[id]} views)`:'';$('editor-status').textContent='Ready · Ctrl + Enter to run';
  const st=questionStats(id);$('current-stats').textContent=`${st.attempts} submissions · ${st.wrong} incorrect · ${st.solved?'Accepted':'Not yet solved'} · hints ${progress.hintViews[id]||0} · solutions viewed ${progress.solutionViews[id]||0}${st.bestTime?` · accepted in ${fmtDuration(st.bestTime)}`:''}`;
  renderQuestionList();
  renderExpectedOutput(id);
}
async function renderExpectedOutput(questionId){
  const status=$('expected-status'),content=$('expected-content');
  if(!current||current.id!==questionId)return;
  if(!db){status.textContent='Waiting';content.innerHTML='<span class="muted">Expected output will appear when the local PostgreSQL engine is ready.</span>';return;}
  status.textContent='Loading preview…';content.innerHTML='<span class="muted">Running the reference query to prepare the expected result.</span>';
  try{
    const result=await executeSQL(questions.find(q=>q.id===questionId).solution);
    if(!current||current.id!==questionId)return;
    const cols=result.fields?.map(f=>f.name)||[],rows=result.rows||[];
    const preview=rows.slice(0,5);
    content.innerHTML=`<div class="expected-columns"><span class="muted">Expected columns</span><div>${cols.map(c=>`<code>${esc(c)}</code>`).join('')}</div></div><div class="expected-preview-label"><span class="muted">Sample rows</span><span class="muted">${rows.length} row(s) total · showing ${preview.length}</span></div>${renderTable(cols,preview)}`;
    status.textContent='Ready';
  }catch(e){
    if(current?.id===questionId){status.textContent='Unavailable';content.innerHTML=`<span class="muted">Could not prepare expected output: ${esc(e.message)}</span>`;}
  }
}
function renderTable(cols,rows){
  if(!cols?.length)return '<p class="muted">Statement completed. No result set returned.</p>';
  return `<div class="table-wrap"><table class="result-table"><thead><tr>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(0,300).map(row=>`<tr>${cols.map(c=>`<td>${esc(row[c]===null?'NULL':typeof row[c]==='object'?JSON.stringify(row[c]):row[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div><small class="muted">${rows.length} row(s)${rows.length>300?' · first 300 displayed':''}</small>`;
}
async function executeSQL(sql){
  if(!db)throw new Error('The PostgreSQL engine is still starting. Wait a moment and try again.');
  if(!sql.trim())throw new Error('Write a query first.');
  const clean=sql.replace(/--[^\n]*/g,'').replace(/\/\*[\s\S]*?\*\//g,'').trim();
  if(!/^(select|with|explain|show)\b/i.test(clean))throw new Error('Only read-only SELECT, WITH, EXPLAIN and SHOW statements are allowed.');
  if(/;\s*\S/.test(clean))throw new Error('Submit one SQL statement at a time.');
  let began=false;
  try{
    await db.exec('BEGIN TRANSACTION READ ONLY');began=true;
    const result=await db.query(sql);
    await db.exec('ROLLBACK');began=false;
    return result;
  }catch(e){if(began){try{await db.exec('ROLLBACK');}catch{}}throw e;}
}
async function runQuery(){
  window.ReHarshDiagnostics?.clear('sql');
  const sql=$('sql-editor').value.trim();if(!sql)return toast('Write a query first.');
  progress.drafts[current.id]=sql;save();$('editor-status').textContent='Executing…';$('query-result').hidden=false;
  try{
    const result=await executeSQL(sql);queryRows=result.rows||[];queryCols=result.fields?.map(f=>f.name)||[];
    $('query-result').innerHTML=`<div class="result-message good">✓ Query executed successfully · ${queryRows.length} row(s). This does not count as an answer attempt.</div>${renderTable(queryCols,queryRows)}`;
    $('editor-status').textContent='Query executed';progress.runs.push({id:current.id,at:new Date().toISOString(),ok:true});save();
  }catch(e){
    $('query-result').innerHTML=(window.ReHarshDiagnostics?.renderError('sql',e.message)||`<div class="result-message bad">SQL error: ${esc(e.message)}</div>`);$('editor-status').textContent='Query error';
    progress.runs.push({id:current.id,at:new Date().toISOString(),ok:false,error:String(e.message).slice(0,250)});save();
  }
}
function normalizeValue(v){
  if(v===null||v===undefined)return null;
  if(typeof v==='bigint')return v.toString();
  if(v instanceof Date)return v.toISOString();
  if(typeof v==='object')return JSON.stringify(v);
  if(typeof v==='string')return v.replace(/(Planning Time|Execution Time):\s*[0-9.]+\s*ms/g,'$1: <timing>');
  return v;
}
function stableRows(rows,cols){
  return (rows||[]).map(r=>JSON.stringify(cols.map(c=>normalizeValue(r[c])))).sort();
}
async function submitAnswer(){
  window.ReHarshDiagnostics?.clear('sql');
  const sql=$('sql-editor').value.trim();if(!sql)return toast('Write your answer before submitting.');
  if(!/^(select|with|explain|show)\b/i.test(sql.replace(/--[^\n]*/g,'').replace(/\/\*[\s\S]*?\*\//g,'').trim()))return toast('Submit a read-only SELECT, WITH, EXPLAIN or SHOW query.');
  const started=startedAt||Date.now(),seconds=Math.max(0,Math.round((Date.now()-started)/1000)),prior=attemptsFor(current.id).length;
  $('editor-status').textContent='Checking answer…';$('query-result').hidden=false;
  let accepted=false,reason='',actual=null;
  try{
    actual=await executeSQL(sql);
    if(!actual.fields?.length)throw new Error('Your query must return a result set.');
    const expected=await executeSQL(current.solution);
    const actualCols=actual.fields.map(f=>f.name),expectedCols=expected.fields.map(f=>f.name);
    const columnsMatch=JSON.stringify(actualCols)===JSON.stringify(expectedCols);
    const rowsMatch=JSON.stringify(stableRows(actual.rows,actualCols))===JSON.stringify(stableRows(expected.rows,expectedCols));
    accepted=columnsMatch&&rowsMatch;
    reason=accepted?'Your result matches the reference output.':!columnsMatch?'Column names or column order differ from the reference output.':'The returned rows differ from the reference output.';
  }catch(e){reason=e.message;}
  const record={id:current.id,at:new Date().toISOString(),date:todayKey(),accepted,seconds,attemptNumber:prior+1,sql,error:accepted?'':reason};
  progress.submissions.push(record);progress.drafts[current.id]=sql;
  if(accepted){progress.review=progress.review.filter(x=>x!==current.id);}
  save();
  $('query-result').innerHTML=accepted
    ?`<div class="result-message good">✓ ACCEPTED · ${reason}</div><div class="result-message info">Question solved in ${fmtDuration(seconds)} · ${record.attemptNumber===1?'First attempt!':`Attempt ${record.attemptNumber}`}.</div>${renderTable(actual.fields.map(f=>f.name),actual.rows||[])}`
    :`${actual?(window.ReHarshDiagnostics?.renderWrong('sql',reason)||''):(window.ReHarshDiagnostics?.renderError('sql',reason)||'')}<div class="result-message bad">✕ ${actual?'WRONG ANSWER':'SQL ERROR'} · ${esc(reason)}</div><div class="result-message info">Submission ${record.attemptNumber} recorded. Your progress is saved. Fix the query and submit again.</div>`;
  $('editor-status').textContent=accepted?'Answer accepted':'Answer not accepted';
  $('current-stats').textContent=`${attemptsFor(current.id).length} submissions · ${attemptsFor(current.id).filter(x=>!x.accepted).length} incorrect · ${isSolved(current.id)?'Accepted':'Not yet solved'}`;
  startedAt=Date.now();renderQuestionList();renderDashboard();if(document.getElementById('analytics').classList.contains('active'))renderAnalytics();
}
function renderDashboard(){
  const ps=window.ReHarshPandas?.getState?.();const sqlSolved=questions.filter(q=>isSolved(q.id)).length,pdSolved=ps?.solvedCount||0,sqlAccepted=progress.submissions.filter(x=>x.accepted).length,pdAccepted=ps?.accepted||0,allSubs=progress.submissions.length+(ps?.submissions.length||0);
  if($('all-solved')){$('all-solved').textContent=`${sqlSolved+pdSolved}/${questions.length+(ps?.bank?.length||210)}`;$('all-solved-sub').textContent=`SQL ${sqlSolved}/${questions.length} · Pandas ${pdSolved}/${ps?.bank?.length||210}`;$('all-submissions').textContent=allSubs;$('all-accuracy').textContent=`Combined accuracy ${percent(sqlAccepted+pdAccepted,allSubs)}%`;$('all-sql-completion').textContent=percent(sqlSolved,questions.length)+'%';$('all-sql-detail').textContent=`${sqlSolved} of ${questions.length} solved`;$('all-pandas-completion').textContent=percent(pdSolved,ps?.bank?.length||210)+'%';$('all-pandas-detail').textContent=`${pdSolved} of ${ps?.bank?.length||200} solved`;}
  const total=questions.length,solved=questions.filter(q=>isSolved(q.id)).length,attempts=progress.submissions,accepted=attempts.filter(x=>x.accepted).length,wrong=attempts.length-accepted,uniqueAttempted=questions.filter(q=>attemptsFor(q.id).length).length,first=questions.filter(q=>attemptsFor(q.id).length&&attemptsFor(q.id)[0].accepted).length,st=streakInfo();
  $('metric-solved').textContent=solved;$('metric-solved-sub').textContent=`${uniqueAttempted} attempted · of ${total} total`;
  $('metric-completion').textContent=percent(solved,total)+'%';$('metric-accuracy').textContent=percent(accepted,attempts.length)+'%';$('metric-accuracy-sub').textContent=`${accepted} accepted / ${attempts.length} submissions`;
  $('metric-first').textContent=percent(first,uniqueAttempted)+'%';$('metric-first-sub').textContent=`${first} first-try accepts / ${uniqueAttempted} attempted`;$('metric-attempts').textContent=attempts.length;$('metric-failed').textContent=`${wrong} incorrect submissions`;
  $('metric-streak').textContent=`${st.current} days`;$('metric-streak-sub').textContent=`Best: ${st.best} days`;$('review-count').textContent=progress.review.length;
  $('last-active').textContent=attempts.length?`Last submission ${new Date(attempts.at(-1).at).toLocaleString()}`:'No practice yet';
  const topics=[...new Set(questions.map(q=>q.topic))].sort();
  $('topic-overview').innerHTML=topics.map(t=>{const qs=questions.filter(q=>q.topic===t),done=qs.filter(q=>isSolved(q.id)).length;return `<div class="topic-row"><span class="topic-name">${esc(t)}</span><div class="track"><i style="width:${percent(done,qs.length)}%"></i></div><strong>${done}/${qs.length}</strong></div>`}).join('');
  $('recent-activity').innerHTML=attempts.slice(-7).reverse().map(a=>{const q=questions.find(q=>q.id===a.id);return `<div class="activity-entry"><div>${esc(q?.title||'Question')}<small>${new Date(a.at).toLocaleString()} · Attempt ${a.attemptNumber} · ${fmtDuration(a.seconds)}</small></div><span class="result-pill ${a.accepted?'accepted':'wrong'}">${a.accepted?'Accepted':'Incorrect'}</span></div>`}).join('')||'Your activity will appear here.';
  const days=[];for(let i=29;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const k=todayKey(d);days.push({k,n:attempts.filter(a=>a.date===k).length});}
  const max=Math.max(1,...days.map(x=>x.n));$('activity-chart').innerHTML=days.map(x=>`<div class="chart-col" title="${x.k}: ${x.n} submissions"><div class="chart-bar" style="height:${Math.max(3,x.n/max*76)}px;opacity:${x.n?1:.22}"></div><small>${x.k.slice(8)}</small></div>`).join('');
  $('activity-total').textContent=`${attempts.length} submissions`;
  const psubs=ps?.submissions||[],pruns=ps?.runs||[],pacc=psubs.filter(x=>x.accepted).length,pwrong=psubs.length-pacc,pattempted=new Set(psubs.map(x=>x.id)).size,pfirst=psubs.filter(x=>x.firstAttempt&&x.accepted).length;
  const pbank=ps?.bank||[],pTopics=[...new Set(pbank.map(q=>q.topic))].sort();
  if($('pd-overview-solved')){$('pd-overview-solved').textContent=pdSolved;$('pd-overview-solved-sub').textContent=`${pattempted} attempted · of ${pbank.length} total`;$('pd-overview-completion').textContent=percent(pdSolved,ps?.bank?.length||210)+'%';$('pd-overview-accuracy').textContent=percent(pacc,psubs.length)+'%';$('pd-overview-accuracy-sub').textContent=`${pacc} accepted / ${psubs.length} submissions`;$('pd-overview-first').textContent=percent(pfirst,pattempted)+'%';$('pd-overview-first-sub').textContent=`${pfirst} first-try accepts / ${pattempted} attempted`;$('pd-overview-attempts').textContent=psubs.length;$('pd-overview-failed').textContent=`${pwrong} incorrect submissions`;$('pd-overview-runs').textContent=pruns.length;}
  if($('pd-topic-overview'))$('pd-topic-overview').innerHTML=pTopics.map(t=>{const qs=pbank.filter(q=>q.topic===t),done=qs.filter(q=>ps?.submissions?.some(s=>s.id===q.id&&s.accepted)).length;return `<div class="topic-row"><span class="topic-name">${esc(t)}</span><div class="track"><i style="width:${percent(done,qs.length)}%"></i></div><strong>${done}/${qs.length}</strong></div>`}).join('')||'<span class="muted">Pandas question bank loading…</span>';
  if($('pd-recent-activity'))$('pd-recent-activity').innerHTML=psubs.slice(-7).reverse().map(a=>{const q=pbank.find(q=>q.id===a.id);return `<div class="activity-entry"><div>${esc(q?.title||'Pandas question')}<small>${new Date(a.at).toLocaleString()} · Attempt ${a.attemptNumber||'—'} · ${fmtDuration(a.seconds||0)}</small></div><span class="result-pill ${a.accepted?'accepted':'wrong'}">${a.accepted?'Accepted':'Incorrect'}</span></div>`}).join('')||'Your Pandas activity will appear here.';
  renderQuestionList();
}
function renderAnalytics(){
  window.ReHarshPandas?.renderAnalytics?.();
  const ps=window.ReHarshPandas?.getState?.();const pdSolved=ps?.solvedCount||0,pdSub=ps?.submissions||[],pdAcc=pdSub.filter(x=>x.accepted).length;
  if($('analytics-combined-content'))$('analytics-combined-content').innerHTML=`<div class=\"analytics-stat\"><b>${questions.filter(q=>isSolved(q.id)).length+pdSolved}/${questions.length+(ps?.bank?.length||210)}</b><span>Questions solved · SQL ${questions.filter(q=>isSolved(q.id)).length}/${questions.length} · Pandas ${pdSolved}/${ps?.bank?.length||210}</span></div><div class=\"analytics-stat\"><b>${progress.submissions.length+pdSub.length}</b><span>Total submissions across both workspaces</span></div><div class=\"analytics-stat\"><b>${percent(progress.submissions.filter(x=>x.accepted).length+pdAcc,progress.submissions.length+pdSub.length)}%</b><span>Combined submission accuracy</span></div><div class=\"analytics-stat\"><b>${percent(questions.filter(q=>isSolved(q.id)).length+pdSolved,questions.length+(ps?.bank?.length||210))}%</b><span>Combined question completion</span></div><div class=\"analytics-stat\"><b>${progress.runs.length+(ps?.runs?.length||0)}</b><span>Total code / query runs</span></div>`;
  if($('analytics-pandas-content'))$('analytics-pandas-content').innerHTML=`<div class=\"analytics-stat\"><b>${pdSolved}/${ps?.bank?.length||210}</b><span>Questions solved</span></div><div class=\"analytics-stat\"><b>${new Set(pdSub.map(x=>x.id)).size}</b><span>Questions attempted</span></div><div class=\"analytics-stat\"><b>${percent(pdAcc,pdSub.length)}%</b><span>Submission accuracy</span></div><div class=\"analytics-stat\"><b>${pdSub.length-pdAcc}</b><span>Incorrect submissions</span></div>`;
  const solved=questions.filter(q=>isSolved(q.id)).length,accepted=progress.submissions.filter(x=>x.accepted).length,wrong=progress.submissions.length-accepted,solvedQs=questions.filter(q=>isSolved(q.id)),avgAttempts=solvedQs.length?solvedQs.reduce((n,q)=>n+attemptsFor(q.id).length,0)/solvedQs.length:0,acceptedTimes=solvedQs.map(q=>attemptsFor(q.id).find(x=>x.accepted)?.seconds||0),avgTime=acceptedTimes.length?acceptedTimes.reduce((a,b)=>a+b,0)/acceptedTimes.length:0;
  $('a-solved').textContent=solved;$('a-wrong').textContent=wrong;$('a-attempts').textContent=avgAttempts?avgAttempts.toFixed(1):'0';$('a-time').textContent=avgTime?fmtDuration(avgTime):'—';$('a-runs').textContent=progress.runs.length;$('a-hints').textContent=Object.values(progress.hintViews).reduce((a,b)=>a+b,0);$('a-solutions').textContent=Object.values(progress.solutionViews).reduce((a,b)=>a+b,0);
  const topics=[...new Set(questions.map(q=>q.topic))].sort();
  $('topic-analytics').innerHTML=topics.map(t=>{const qs=questions.filter(q=>q.topic===t),sub=progress.submissions.filter(a=>qs.some(q=>q.id===a.id)),ok= sub.filter(a=>a.accepted).length,done=qs.filter(q=>isSolved(q.id)).length;return `<div><div class="topic-row"><span class="topic-name">${esc(t)}</span><div class="track"><i style="width:${percent(done,qs.length)}%"></i></div><strong>${done}/${qs.length}</strong></div><small class="muted">${percent(ok,sub.length)}% submission accuracy · ${sub.length} submissions</small></div>`}).join('');
  const levels=['Beginner','Intermediate','Advanced'];$('difficulty-analytics').innerHTML=levels.map(l=>{const qs=questions.filter(q=>q.difficulty===l),done=qs.filter(q=>isSolved(q.id)).length;return `<div class="topic-row"><span class="topic-name">${l}</span><div class="track"><i style="width:${percent(done,qs.length)}%"></i></div><strong>${done}/${qs.length}</strong></div>`}).join('');
  const weak=questions.map(q=>({...q,st:questionStats(q.id)})).filter(q=>q.st.attempts&&!q.st.solved||progress.review.includes(q.id)).sort((a,b)=>b.st.wrong-a.st.wrong||b.st.attempts-a.st.attempts).slice(0,8);
  $('weak-questions').innerHTML=weak.map(q=>`<div class="activity-entry"><div><b>${esc(q.title)}</b><small>${esc(q.topic)} · ${q.st.attempts} submissions · ${q.st.wrong} incorrect</small></div><button class="small-btn" data-open="${q.id}">Practise</button></div>`).join('')||'<div class="empty-state">No weak questions identified yet. Keep practising.</div>';
  document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>goPractice(Number(b.dataset.open)));
  const hist=[...progress.submissions].reverse().slice(0,100);$('history-count').textContent=`${progress.submissions.length} records`;
  $('submission-history').innerHTML=hist.map(a=>{const q=questions.find(q=>q.id===a.id);return `<tr><td>${new Date(a.at).toLocaleString()}</td><td>${esc(q?.title||`Question ${a.id}`)}</td><td><span class="result-pill ${a.accepted?'accepted':'wrong'}">${a.accepted?'Accepted':'Incorrect'}</span></td><td>${fmtDuration(a.seconds)}</td><td>${a.attemptNumber}</td></tr>`}).join('')||'<tr><td colspan="5">No submissions yet.</td></tr>';
}
function renderReview(){
  const sqlList=questions.filter(q=>progress.review.includes(q.id)||(!isSolved(q.id)&&attemptsFor(q.id).length>0)).map(q=>({kind:'SQL',id:q.id,title:q.title,topic:q.topic,attempts:questionStats(q.id).attempts,wrong:questionStats(q.id).wrong}));
  const ps=window.ReHarshPandas?.getState?.();const pdList=(ps?.bank||[]).filter(q=>(ps.progress.review||[]).includes(q.id)||(!ps.submissions.some(x=>x.id===q.id&&x.accepted)&&ps.submissions.some(x=>x.id===q.id))).map(q=>{const at=ps.submissions.filter(x=>x.id===q.id);return {kind:'Pandas',id:q.id,title:q.title,topic:q.topic,attempts:at.length,wrong:at.filter(x=>!x.accepted).length};});
  const list=[...sqlList,...pdList];$('review-count').textContent=list.length;
  $('revision-list').innerHTML=list.map(q=>`<div class="revision-entry"><div><span class="workspace-chip ${q.kind==='Pandas'?'pandas-chip':'sql-chip'}">${q.kind}</span><b>${String(q.id).padStart(3,'0')} · ${esc(q.title)}</b><small>${esc(q.topic)} · ${q.attempts} submissions · ${q.wrong} incorrect</small></div><div><button class="small-btn" data-revise-kind="${q.kind}" data-revise-id="${q.id}">Practise</button><button class="small-btn" data-unflag-kind="${q.kind}" data-unflag-id="${q.id}">Remove</button></div></div>`).join('')||'<div class="empty-state">Your revision queue is empty. Mark questions for revision in either workspace.</div>';
  document.querySelectorAll('[data-revise-kind]').forEach(b=>b.onclick=()=>{const id=Number(b.dataset.reviseId);if(b.dataset.reviseKind==='SQL'){goPractice(id)}else{document.querySelector('[data-page="pandas-practice"]')?.click();window.ReHarshPandas?.openQuestion(id)}});
  document.querySelectorAll('[data-unflag-kind]').forEach(b=>b.onclick=()=>{const id=Number(b.dataset.unflagId);if(b.dataset.unflagKind==='SQL'){progress.review=progress.review.filter(x=>x!==id);save()}else window.ReHarshPandas?.removeReview(id);renderReview();renderDashboard()});
}
function toggleIn(arr,id){const i=arr.indexOf(id);if(i<0)arr.push(id);else arr.splice(i,1);save();return i<0;}
function saveNotes(){if(!current)return;progress.notes[current.id]=$('question-note').value;if($('mark-review').checked&&!progress.review.includes(current.id))progress.review.push(current.id);if(!$('mark-review').checked)progress.review=progress.review.filter(x=>x!==current.id);save();$('note-state').textContent='Saved ✓';renderDashboard();toast('Notes saved locally.');}
function showHint(){if(!current)return;progress.hintViews[current.id]=(progress.hintViews[current.id]||0)+1;save();$('hint-box').hidden=false;$('hint-box').innerHTML=`<b>Hint</b><p>${esc(current.hint||'Break the problem into its required output columns and filtering conditions.')}</p>`;$('hint-used').textContent=`(${progress.hintViews[current.id]} views)`;}
function showSolution(){if(!current)return;progress.solutionViews[current.id]=(progress.solutionViews[current.id]||0)+1;save();$('solution-box').hidden=false;$('solution-box').innerHTML=`<b>Reference solution</b><pre>${esc(current.solution)}</pre><p>${esc(current.explanation||'')}</p><small class="muted">Reference result is checked against the current sample dataset. Viewing a solution is tracked and does not count as a submission.</small>`;}
function download(name,content,type='application/json'){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
function backup(){const payload={app:'QueryLab',version:2,exportedAt:new Date().toISOString(),questionBankVersion:questions.length,progress,pandasProgress:window.ReHarshPandas?.getState?.()?.progress||null};download(`querylab-backup-${todayKey()}.json`,JSON.stringify(payload,null,2));toast('Backup downloaded. Keep it somewhere safe.');}
function restore(file){const reader=new FileReader();reader.onload=()=>{try{const data=JSON.parse(reader.result);if(data.app!=='QueryLab'||data.version!==2||!data.progress?.submissions)throw new Error('This is not a valid QueryLab backup.');if(!confirm('Restore this backup? Your current local progress will be replaced.'))return;progress={...emptyProgress(),...data.progress};if(data.pandasProgress)window.ReHarshPandas?.setProgress?.(data.pandasProgress);save();renderDashboard();renderAnalytics();renderReview();toast('Backup restored.');}catch(e){toast(e.message);}};reader.readAsText(file);}
function csvEscape(v){return '"'+String(v??'').replace(/"/g,'""')+'"';}
function exportCSV(){const rows=[['submitted_at','question_id','question_title','topic','difficulty','accepted','attempt_number','seconds','sql','error'],...progress.submissions.map(a=>{const q=questions.find(q=>q.id===a.id);return [a.at,a.id,q?.title,q?.topic,q?.difficulty,a.accepted,a.attemptNumber,a.seconds,a.sql,a.error];})];download('querylab-submissions.csv',rows.map(r=>r.map(csvEscape).join(',')).join('\n'),'text/csv');}
function exportAnalytics(){const rows=[['workspace','question_id','title','topic','difficulty','attempts','accepted','incorrect','first_attempt_correct','bookmarked','in_revision'],...questions.map(q=>{const st=questionStats(q.id);return ['SQL',q.id,q.title,q.topic,q.difficulty,st.attempts,st.solved,st.wrong,st.first,progress.bookmarks.includes(q.id),progress.review.includes(q.id)];}),...(window.ReHarshPandas?.getState?.()?.bank||[]).map(q=>{const ps=window.ReHarshPandas.getState(),ss=ps.submissions.filter(x=>x.id===q.id),ok=ss.some(x=>x.accepted);return ['Pandas',q.id,q.title,q.topic,q.difficulty,ss.length,ok,ss.filter(x=>!x.accepted).length,!!ss[0]?.accepted,ps.bookmarks.includes(q.id),ps.review.includes(q.id)];})];download('reharsh-combined-question-analytics.csv',rows.map(r=>r.map(csvEscape).join(',')).join('\n'),'text/csv');}
async function resetDatabase(){if(!confirm('Reset the sample SQL database? Your progress, notes and bookmarks will remain.'))return;try{await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');const seed=await fetch('data/init_db.sql').then(r=>r.text());await db.exec(seed);toast('Sample database reset.');}catch(e){toast('Reset failed: '+e.message);}}
function resetProgress(){if(!confirm('This permanently clears all local submissions, notes, bookmarks and revision flags. Export a backup first. Continue?'))return;progress=emptyProgress();save();renderDashboard();renderAnalytics();renderReview();if(current)openQuestion(current.id);toast('Learning progress reset.');}
function escConcept(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function renderConceptList(){
  if(!conceptLessons.length)return;
  const search=($('concept-search').value||'').toLowerCase();
  const list=conceptLessons.filter(x=>(conceptLevel==='All'||x.level===conceptLevel)&&(!search||(x.title+' '+x.summary+' '+x.category+' '+x.level).toLowerCase().includes(search)));
  $('concept-count').textContent=`${conceptLessons.length} lessons · ${conceptLessons.filter(x=>conceptProgress.completed.includes(x.id)).length} completed`;
  $('concept-completed').textContent=`${conceptProgress.completed.length}/${conceptLessons.length}`;
  $('concept-list').innerHTML=list.map(x=>`<button class="concept-item ${activeConcept===x.id?'active':''}" data-concept="${x.id}"><span class="done-mark">${conceptProgress.completed.includes(x.id)?'✓':''}</span><strong>${escConcept(x.title)}</strong><small>${x.level} · ${escConcept(x.category)}</small></button>`).join('')||'<p class="muted">No lessons match your search.</p>';
  $('concept-list').querySelectorAll('[data-concept]').forEach(b=>b.onclick=()=>openConcept(b.dataset.concept));
}
function openConcept(id){
  const lesson=conceptLessons.find(x=>x.id===id);if(!lesson)return;activeConcept=id;renderConceptList();
  const idx=conceptLessons.findIndex(x=>x.id===id),done=conceptProgress.completed.includes(id);
  const sections=lesson.sections.map(s=>`<section class="lesson-section"><h3>${escConcept(s[0])}</h3><p>${escConcept(s[1])}</p><pre><code>${escConcept(s[2])}</code></pre><div class="lesson-note">${escConcept(s[3])}</div></section>`).join('');
  $('concept-reader').innerHTML=`<div class="lesson-topline"><span class="lesson-kicker">${escConcept(lesson.category)} · ${lesson.id}</span><span class="concept-level">${lesson.level}</span></div><h2 class="lesson-title">${escConcept(lesson.title)}</h2><p class="lesson-summary">${escConcept(lesson.summary)}</p><div class="concept-progress"><i style="width:${conceptProgress.completed.length/Math.max(1,conceptLessons.length)*100}%"></i></div>${sections}<div class="lesson-exercise"><h3>Try it yourself</h3><p>${escConcept(lesson.practice)}</p><div class="lesson-actions" style="margin-top:12px"><button class="btn btn-secondary" id="lesson-practice">Open SQL practice →</button></div></div><div class="lesson-footer"><small>${idx+1} of ${conceptLessons.length} lessons · ${done?'Completed':'Not completed'}</small><div class="lesson-nav"><button class="btn btn-secondary" id="lesson-prev" ${idx===0?'disabled':''}>← Previous</button><button class="btn btn-primary" id="lesson-complete">${done?'Mark as not completed':'✓ Mark completed'}</button><button class="btn btn-secondary" id="lesson-next" ${idx===conceptLessons.length-1?'disabled':''}>Next →</button></div></div>`;
  $('lesson-practice').onclick=()=>{setPage('practice');const match=questions.find(q=>(q.topic||'').toLowerCase().includes(lesson.practice.toLowerCase())||(q.topic||'').toLowerCase().includes(lesson.category.toLowerCase()));if(match)openQuestion(match.id);};
  $('lesson-prev').onclick=()=>openConcept(conceptLessons[idx-1].id);$('lesson-next').onclick=()=>openConcept(conceptLessons[idx+1].id);
  $('lesson-complete').onclick=()=>{if(conceptProgress.completed.includes(id))conceptProgress.completed=conceptProgress.completed.filter(x=>x!==id);else conceptProgress.completed.push(id);saveConceptProgress();openConcept(id);toast(conceptProgress.completed.includes(id)?'Lesson marked complete.':'Lesson moved back to in progress.');};
}
function initUI(){
  $('concept-search').addEventListener('input',renderConceptList);
  $('concept-level-filters').querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>{conceptLevel=b.dataset.level;$('concept-level-filters').querySelectorAll('[data-level]').forEach(x=>x.classList.toggle('active',x===b));renderConceptList();});
  const topics=[...new Set(questions.map(q=>q.topic))].sort();topics.forEach(t=>{const o=document.createElement('option');o.value=t;o.textContent=t;$('topic-filter').append(o);});
  $('question-total').textContent=questions.length;const applyTheme=theme=>{progress.theme=theme;document.documentElement.dataset.theme=theme;const toggle=$('theme-toggle');if(toggle){toggle.querySelector('.theme-glyph').textContent=theme==='dark'?'☼':'◐';toggle.querySelector('.theme-label').textContent=theme==='dark'?'Light appearance':'Dark appearance';toggle.setAttribute('aria-label',theme==='dark'?'Switch to light appearance':'Switch to dark appearance');}document.querySelector('meta[name=theme-color]')?.setAttribute('content',theme==='dark'?'#151b20':'#f4f6f8');window.dispatchEvent(new CustomEvent('reharsh:theme-change',{detail:theme}));};
  $('theme-toggle').onclick=()=>{applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');save();};
  applyTheme(progress.theme||'light');
  document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>setPage(b.dataset.page));document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{const target=b.dataset.go;if(target==='practice')goPractice();else setPage(target);});
  $('first-question').onclick=()=>goPractice(questions[0].id);
  ['question-search','topic-filter','difficulty-filter','status-filter','sort-filter'].forEach(id=>$(id).addEventListener(id==='question-search'?'input':'change',renderQuestionList));
  $('mode-topic').onclick=()=>{mode='topic';$('mode-topic').classList.add('active');$('mode-random').classList.remove('active');renderQuestionList();};
  $('mode-random').onclick=()=>{mode='random';$('mode-random').classList.add('active');$('mode-topic').classList.remove('active');renderQuestionList();};
  $('sql-editor').addEventListener('input',()=>{if(current){progress.drafts[current.id]=$('sql-editor').value;save();}});
  $('sql-editor').addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();runQuery();}});
  $('run-btn').onclick=runQuery;$('submit-btn').onclick=submitAnswer;$('clear-btn').onclick=()=>{$('sql-editor').value='';if(current){progress.drafts[current.id]='';save();}};
  $('format-btn').onclick=()=>{const t=$('sql-editor');t.value=t.value.replace(/\s+(FROM|WHERE|JOIN|LEFT JOIN|RIGHT JOIN|FULL JOIN|INNER JOIN|GROUP BY|HAVING|ORDER BY|LIMIT|UNION|WITH)\b/gi,'\n$1').replace(/,\s*/g,',\n  ');if(current){progress.drafts[current.id]=t.value;save();}};
  $('next-btn').onclick=()=>{const idx=questions.findIndex(q=>q.id===current?.id);openQuestion(questions[(idx+1)%questions.length].id);};
  $('bookmark-btn').onclick=()=>{const add=toggleIn(progress.bookmarks,current.id);$('bookmark-btn').textContent=add?'★ Bookmarked':'☆ Bookmark';$('bookmark-btn').classList.toggle('selected',add);renderQuestionList();};
  $('review-btn').onclick=()=>{const add=toggleIn(progress.review,current.id);$('review-btn').textContent=add?'✓ In revision':'＋ Revision';$('mark-review').checked=add;renderDashboard();};
  $('save-note-btn').onclick=saveNotes;$('hint-btn').onclick=showHint;$('solution-btn').onclick=showSolution;
  $('review-unsolved').onclick=()=>{questions.filter(q=>!isSolved(q.id)).forEach(q=>{if(!progress.review.includes(q.id))progress.review.push(q.id);});const ps=window.ReHarshPandas?.getState?.();if(ps){window.ReHarshPandas.addAllUnsolved();}save();renderReview();renderDashboard();toast('Unsolved SQL and Pandas questions added to revision.');};
  $('backup-btn').onclick=backup;$('backup-csv-btn').onclick=exportCSV;$('export-analytics').onclick=exportAnalytics;$('restore-btn').onclick=()=>$('restore-file').click();$('restore-file').onchange=e=>{if(e.target.files[0])restore(e.target.files[0]);};
  $('reset-progress-btn').onclick=resetProgress;$('reset-db-btn').onclick=resetDatabase;
  document.querySelectorAll('[data-analytics-tab]').forEach(btn=>btn.onclick=()=>{document.querySelectorAll('[data-analytics-tab]').forEach(x=>x.classList.toggle('active',x===btn));['combined','sql','pandas'].forEach(k=>{const el=$('analytics-'+k);if(el)el.hidden=k!==btn.dataset.analyticsTab;});});
  renderDashboard();renderAnalytics();renderReview();
}
document.addEventListener('reharsh:pandas-ready',()=>{renderDashboard();renderAnalytics();renderReview();});
document.addEventListener('reharsh:pandas-progress',()=>{renderDashboard();renderAnalytics();renderReview();});

async function boot(){
  const loaded=await Promise.all([fetch('data/questions.json').then(r=>r.json()),fetch('data/concepts.json').then(r=>r.json())]);questions=loaded[0];conceptLessons=loaded[1].lessons;initUI();
  try{
    $('db-state').textContent='Loading PostgreSQL';$('db-detail').textContent='Initialising local database…';
    db=await PGlite.create('idb://querylab-postgres-v2');
    const check=await db.query("SELECT to_regclass('public.customers') AS table_name");
    if(!check.rows[0].table_name){const seed=await fetch('data/init_db.sql').then(r=>r.text());await db.exec(seed);}
    const count=await db.query('SELECT COUNT(*)::int AS n FROM customers');
    try {
      const meta=await db.query("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name, ordinal_position");
      const schema={};
      for(const row of meta.rows){(schema[row.table_name]||(schema[row.table_name]=[])).push(row.column_name);}
      window.__RH_SQL_SCHEMA__=schema;
      window.ReHarshIntelliSense?.setSqlSchema(schema);
      document.dispatchEvent(new CustomEvent('reharsh:sql-schema',{detail:schema}));
    } catch(schemaError) { console.warn('SQL IntelliSense schema unavailable',schemaError); }
    $('db-dot').classList.add('ok');$('db-state').textContent='PostgreSQL ready';$('db-detail').textContent=`${count.rows[0].n} customers · Saved locally`;
    $('schema-engine').textContent='PostgreSQL ready';$('schema-engine').classList.add('tag-success');$('schema-status').textContent=`Local PostgreSQL is ready. ${count.rows[0].n} sample customers loaded. The database is stored in this browser using IndexedDB.`;
    $('offline-status').textContent='SQL engine initialised · local database active';
    if(current)renderExpectedOutput(current.id);
  }catch(e){
    $('db-dot').classList.add('bad');$('db-state').textContent='SQL engine unavailable';$('db-detail').textContent=e.message;
    $('schema-status').textContent='PostgreSQL could not start: '+e.message;$('offline-status').textContent='The bundled SQL engine could not start. Reload once and check the app files.';
  }
  if('serviceWorker' in navigator){try{
    await navigator.serviceWorker.register('./sw.js');
    if(!navigator.serviceWorker.controller){$('offline-status').textContent='App cache installed · refresh once while online to cache PostgreSQL runtime files.';}
    else{
      $('offline-status').textContent='App shell and PostgreSQL runtime loaded · checking offline cache…';
      const worker=navigator.serviceWorker.controller;
      const channel=new MessageChannel();
      channel.port1.onmessage=e=>{const files=e.data?.files||[];const ready=['pglite.wasm','initdb.wasm','pglite.data'].every(name=>files.some(x=>x.includes(name)));$('offline-status').textContent=ready?'Offline-ready · app shell and PostgreSQL runtime cached':'App shell cached · PostgreSQL runtime assets: '+files.length+' cached; keep this page online for one more reload if needed.';};
      worker.postMessage({type:'CACHE_STATUS'},[channel.port2]);
    }
  }catch(e){console.warn('Service worker registration failed',e);$('offline-status').textContent='Offline cache unavailable in this browser context.';}}
  updateConnection();window.addEventListener('online',updateConnection);window.addEventListener('offline',updateConnection);
}
function updateConnection(){$('connection-label').textContent=navigator.onLine?'Online':'Offline';$('connection-label').parentElement.querySelector('i').style.background=navigator.onLine?'var(--green)':'var(--amber)';}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('install-btn').hidden=false;});
$('install-btn').onclick=async()=>{if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$('install-btn').hidden=true;};
boot().catch(e=>{console.error(e);$('db-state').textContent='Startup error';$('db-detail').textContent=e.message;});
