/* Monaco-powered editor layer for Re-Harsh. Existing application logic continues
   to read/write the original textarea value, so drafts and progress storage stay intact. */
const MONACO_VERSION = '0.52.2';
const MONACO_ROOT = `https://cdn.jsdelivr.net/npm/monaco-editor@${MONACO_VERSION}/min/`;
let pythonFrames = window.__RH_PYTHON_FRAMES__ || {};
const pandasMethods = [
  ['head','head(n=5)','Return the first n rows.'],['tail','tail(n=5)','Return the last n rows.'],['sort_values','sort_values(by, ascending=True)','Sort rows by column values.'],['sort_index','sort_index(axis=0, ascending=True)','Sort by index.'],['groupby','groupby(by, as_index=True)','Group rows for aggregation.'],['agg','agg(func=None, **kwargs)','Aggregate grouped or selected data.'],['merge','merge(right, how="inner", on=None)','Join two DataFrames.'],['join','join(other, how="left")','Join using index or key.'],['drop','drop(labels=None, columns=None)','Remove rows or columns.'],['dropna','dropna(axis=0, how="any")','Remove missing values.'],['fillna','fillna(value=None)','Fill missing values.'],['drop_duplicates','drop_duplicates(subset=None)','Remove duplicate rows.'],['value_counts','value_counts(normalize=False)','Count distinct values.'],['nunique','nunique(dropna=True)','Count distinct entries.'],['describe','describe()','Summary statistics.'],['info','info()','DataFrame structure.'],['isna','isna()','Detect missing values.'],['notna','notna()','Detect non-missing values.'],['rename','rename(columns=None)','Rename labels.'],['reset_index','reset_index(drop=False)','Reset the index.'],['set_index','set_index(keys)','Set the index.'],['pivot_table','pivot_table(values=None, index=None, columns=None)','Create a pivot table.'],['pivot','pivot(index=None, columns=None, values=None)','Reshape data.'],['melt','melt(id_vars=None, value_vars=None)','Convert wide data to long form.'],['apply','apply(func, axis=0)','Apply a function.'],['transform','transform(func)','Transform values.'],['astype','astype(dtype)','Change data types.'],['rolling','rolling(window)','Create a rolling window.'],['corr','corr(method="pearson")','Calculate correlations.'],['copy','copy(deep=True)','Copy the DataFrame.']
];
const wait = ms => new Promise(r => setTimeout(r, ms));
function loadLoader(){return new Promise((resolve,reject)=>{if(window.require?.config)return resolve();const s=document.createElement('script');s.src=MONACO_ROOT+'vs/loader.js';s.onload=resolve;s.onerror=()=>reject(new Error('Could not load Monaco Editor. Connect to the internet once, then reload.'));document.head.appendChild(s);});}
function monacoReady(){return new Promise((resolve,reject)=>{window.require.config({paths:{vs:MONACO_ROOT+'vs'}});window.require(['vs/editor/editor.main'],resolve,reject);});}
function defineReHarshThemes(){
  monaco.editor.defineTheme('reharsh-light',{base:'vs',inherit:true,rules:[{token:'comment',foreground:'71818A',fontStyle:'italic'},{token:'keyword',foreground:'286B78',fontStyle:'bold'},{token:'string',foreground:'287A5D'},{token:'number',foreground:'9A6532'},{token:'delimiter',foreground:'53636D'}],colors:{'editor.background':'#FFFFFF','editor.foreground':'#18232D','editorLineNumber.foreground':'#A1ADB5','editorLineNumber.activeForeground':'#286B78','editorCursor.foreground':'#286B78','editor.selectionBackground':'#DCEDEF','editor.inactiveSelectionBackground':'#EAF2F3','editor.lineHighlightBackground':'#F6F9FA','editorIndentGuide.background1':'#E7ECEF','editorIndentGuide.activeBackground1':'#C4D4D8','editorWidget.background':'#FFFFFF','editorWidget.border':'#DCE3E8', 'editorSuggestWidget.background':'#FFFFFF','editorSuggestWidget.foreground':'#17243A','editorSuggestWidget.border':'#C9D8EA','editorSuggestWidget.selectedBackground':'#E5F0FF','editorSuggestWidget.selectedForeground':'#123F9B','editorSuggestWidget.highlightForeground':'#1558D6','editorSuggestWidget.focusHighlightForeground':'#1558D6','editorSuggestWidget.selectedIconForeground':'#1558D6','editorSuggestWidgetStatus.foreground':'#61738D','editorSuggestWidgetStatus.background':'#F7FAFF' }});
  monaco.editor.defineTheme('reharsh-dark',{base:'vs-dark',inherit:true,rules:[{token:'comment',foreground:'87999F',fontStyle:'italic'},{token:'keyword',foreground:'91C9CB',fontStyle:'bold'},{token:'string',foreground:'9BC8A8'},{token:'number',foreground:'D7B27C'}],colors:{'editor.background':'#192229','editor.foreground':'#EDF3F5','editorLineNumber.foreground':'#71818A','editorLineNumber.activeForeground':'#A1D0D1','editorCursor.foreground':'#A1D0D1','editor.selectionBackground':'#29454A','editor.inactiveSelectionBackground':'#23383D','editor.lineHighlightBackground':'#202C34','editorIndentGuide.background1':'#34434C','editorIndentGuide.activeBackground1':'#58777D','editorWidget.background':'#202C34','editorWidget.border':'#40525C', 'editorSuggestWidget.background':'#17283E','editorSuggestWidget.foreground':'#EDF5FF','editorSuggestWidget.border':'#355273','editorSuggestWidget.selectedBackground':'#24466F','editorSuggestWidget.selectedForeground':'#FFFFFF','editorSuggestWidget.highlightForeground':'#8FC0FF','editorSuggestWidget.focusHighlightForeground':'#8FC0FF','editorSuggestWidget.selectedIconForeground':'#B9D7FF','editorSuggestWidgetStatus.foreground':'#A9BDD8','editorSuggestWidgetStatus.background':'#14243A' }});
}
function mount(textarea, language, height){
  if(!textarea || textarea.dataset.monacoMounted)return null;
  textarea.dataset.monacoMounted='1';
  const host=document.createElement('div');host.className='rh-monaco-host';host.style.height=height;host.style.minHeight=height;
  textarea.insertAdjacentElement('afterend',host);
  textarea.style.display='none';textarea.setAttribute('aria-hidden','true');
  const model=monaco.editor.createModel(textarea.value||'',language);
  const editor=monaco.editor.create(host,{model,theme:document.documentElement.dataset.theme==='light'?'reharsh-light':'reharsh-dark',automaticLayout:true,minimap:{enabled:false},fontSize:13,lineHeight:21, fontFamily:"'Cascadia Code','Fira Code',Consolas,monospace",fontLigatures:true,scrollBeyondLastLine:false,wordWrap:'off',tabSize:4,insertSpaces:true,renderWhitespace:'selection',bracketPairColorization:{enabled:true},guides:{bracketPairs:true,indentation:true},quickSuggestions:{other:true,comments:false,strings:false},suggestOnTriggerCharacters:true,wordBasedSuggestions:'off',suggest:{maxVisibleSuggestions:8,showWords:false,preview:false,filterGraceful:true,localityBonus:true,shareSuggestSelections:true,showIcons:false,showStatusBar:true,insertMode:'replace'},fixedOverflowWidgets:false,parameterHints:{enabled:true,cycle:true},hover:{enabled:true},folding:true,glyphMargin:true,smoothScrolling:true,padding:{top:10,bottom:10},stickyScroll:{enabled:true},});
  const proto=HTMLTextAreaElement.prototype,desc=Object.getOwnPropertyDescriptor(proto,'value');
  Object.defineProperty(textarea,'value',{configurable:true,get(){return editor.getValue();},set(v){const value=String(v??'');if(editor.getValue()!==value)editor.setValue(value);}});
  Object.defineProperty(textarea,'selectionStart',{configurable:true,get(){return editor.getModel().getOffsetAt(editor.getPosition());}});
  Object.defineProperty(textarea,'selectionEnd',{configurable:true,get(){return editor.getModel().getOffsetAt(editor.getPosition());}});
  textarea.setRangeText=(replacement,start,end,mode='preserve')=>{const m=editor.getModel(),a=m.getPositionAt(start),b=m.getPositionAt(end);editor.executeEdits('textarea-compat',[{range:new monaco.Range(a.lineNumber,a.column,b.lineNumber,b.column),text:replacement}]);if(mode==='end')editor.setPosition(m.getPositionAt(start+replacement.length));};
  editor.onDidChangeModelContent(()=>textarea.dispatchEvent(new Event('input',{bubbles:true})));
  editor.onDidFocusEditorText(()=>textarea.dispatchEvent(new Event('focus')));
  editor.addCommand(monaco.KeyMod.CtrlCmd|monaco.KeyCode.Enter,()=>{const target=textarea.id==='sql-editor'?'run-btn':'pd-run';document.getElementById(target)?.click();});
  editor.addCommand(monaco.KeyMod.CtrlCmd|monaco.KeyCode.KeyS,()=>{});
  textarea.__monaco=editor;
  return editor;
}
function registerCompletions(){
  const sqlWords='SELECT DISTINCT FROM WHERE AND OR NOT IN LIKE ILIKE IS NULL AS CASE WHEN THEN ELSE END JOIN INNER JOIN LEFT JOIN RIGHT JOIN FULL OUTER JOIN ON USING GROUP BY HAVING ORDER BY ASC DESC LIMIT OFFSET UNION UNION ALL WITH OVER PARTITION BY ROWS BETWEEN CURRENT ROW COUNT SUM AVG MIN MAX ROUND COALESCE NULLIF DATE_TRUNC EXTRACT NOW CURRENT_DATE ROW_NUMBER RANK DENSE_RANK LAG LEAD STRING_AGG ARRAY_AGG'.split(' ');
  monaco.languages.registerCompletionItemProvider('sql',{triggerCharacters:['.',' '],provideCompletionItems:(model,pos)=>{const word=model.getWordUntilPosition(pos),range={startLineNumber:pos.lineNumber,startColumn:word.startColumn,endLineNumber:pos.lineNumber,endColumn:word.endColumn};return {suggestions:sqlWords.filter(w=>!word.word||w.toLowerCase().startsWith(word.word.toLowerCase())).map(w=>({label:w,kind:monaco.languages.CompletionItemKind.Keyword,insertText:w,range,detail:'PostgreSQL'}))};}});
  const pyBuiltins=['print','len','range','sum','min','max','sorted','enumerate','zip','round','abs','type','isinstance','list','dict','set','tuple','str','int','float','any','all','map','filter'];
  const pyKeywords=['True','False','None','if','elif','else','for','while','def','return','class','try','except','with','lambda','import','from','as','and','or','not','is','in'];
  const pyGlobals=['pd.DataFrame','pd.Series','pd.merge','pd.concat','pd.to_datetime','pd.crosstab','np.array','np.arange','np.mean','np.median'];
  function pySuggestions(model,pos){
    const line=model.getLineContent(pos.lineNumber),before=line.slice(0,pos.column-1),word=model.getWordUntilPosition(pos),range={startLineNumber:pos.lineNumber,startColumn:word.startColumn,endLineNumber:pos.lineNumber,endColumn:word.endColumn};
    const dot=before.match(/([A-Za-z_]\w*)\.([A-Za-z_]\w*)?$/), bracket=before.match(/([A-Za-z_]\w*)\[\s*[\"']([^\"']*)$/);
    let items=[];
    if(dot){const receiver=dot[1],cols=pythonFrames[receiver]||[];items=pandasMethods.map(([label,signature,detail])=>({label,signature,detail,kind:monaco.languages.CompletionItemKind.Method}));
      if(cols.length)items.push(...['columns','dtypes','shape','index'].map(label=>({label,signature:label,detail:'DataFrame attribute',kind:monaco.languages.CompletionItemKind.Property})));
    } else if(bracket){const cols=pythonFrames[bracket[1]]||[];items=cols.map(label=>({label,detail:'Column in '+bracket[1],kind:monaco.languages.CompletionItemKind.Field,insertText:label+"']"}));}
    else if(/\bpd\.[A-Za-z_]*$/.test(before))items=pyGlobals.filter(x=>x.startsWith('pd.')).map(x=>({label:x.slice(3),detail:'Pandas API',kind:monaco.languages.CompletionItemKind.Function}));
    else items=[...pyBuiltins.map(label=>({label,detail:'Python built-in',kind:monaco.languages.CompletionItemKind.Function})),...pyKeywords.map(label=>({label,detail:'Python keyword',kind:monaco.languages.CompletionItemKind.Keyword})),...Object.keys(pythonFrames).map(label=>({label,detail:'Available DataFrame',kind:monaco.languages.CompletionItemKind.Variable}))];
    const needle=word.word.toLowerCase();
    let filtered=items.filter(x=>!needle||x.label.toLowerCase().startsWith(needle));
    // Recover common one-character near misses in DataFrame method names.
    if(!filtered.length && dot && needle.length>=5){
      const near=(a,b)=>{if(Math.abs(a.length-b.length)>1)return false;let i=0,j=0,edits=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++edits>1)return false;if(a.length>b.length)i++;else if(a.length<b.length)j++;else{i++;j++;}}if(i<a.length||j<b.length)edits++;return edits<=1;};
      filtered=items.filter(x=>near(needle,x.label.toLowerCase()));
    }
    return filtered.slice(0,8).map(x=>({label:x.label,kind:x.kind,detail:x.detail,documentation:x.signature||x.detail,insertText:x.insertText||x.label,range}));
  }
  monaco.languages.registerCompletionItemProvider('python',{triggerCharacters:['.','['],provideCompletionItems:(model,pos)=>({suggestions:pySuggestions(model,pos)})});
  const signatures={
    head:{label:'head(n=5)',documentation:'Return the first n rows.',params:['n=5']},tail:{label:'tail(n=5)',documentation:'Return the last n rows.',params:['n=5']},
    sort_values:{label:'sort_values(by, *, ascending=True, inplace=False)',documentation:'Sort rows by one or more column values.',params:['by','ascending=True','inplace=False']},
    groupby:{label:'groupby(by, *, as_index=True, sort=True)',documentation:'Group rows for aggregation.',params:['by','as_index=True','sort=True']},
    merge:{label:'merge(right, how="inner", on=None)',documentation:'Combine DataFrames using database-style joins.',params:['right','how="inner"','on=None']},
    fillna:{label:'fillna(value=None, *, method=None)',documentation:'Fill missing values.',params:['value=None','method=None']},
    dropna:{label:'dropna(axis=0, how="any")',documentation:'Remove missing values.',params:['axis=0','how="any"']},
    value_counts:{label:'value_counts(normalize=False, sort=True)',documentation:'Count unique values.',params:['normalize=False','sort=True']},
    pivot_table:{label:'pivot_table(values=None, index=None, columns=None, aggfunc="mean")',documentation:'Create a spreadsheet-style pivot table.',params:['values=None','index=None','columns=None','aggfunc="mean"']},
    print:{label:'print(*objects, sep=" ", end="\n")',documentation:'Print objects to the output stream.',params:['*objects','sep=" "','end="\n"']},
    read_csv:{label:'read_csv(filepath_or_buffer, sep=",", usecols=None)',documentation:'Read a CSV file into a DataFrame.',params:['filepath_or_buffer','sep=","','usecols=None']}
  };
  monaco.languages.registerSignatureHelpProvider('python',{
    signatureHelpTriggerCharacters:['(',','],signatureHelpRetriggerCharacters:[','],
    provideSignatureHelp(model,pos){
      const text=model.getValueInRange({startLineNumber:1,startColumn:1,endLineNumber:pos.lineNumber,endColumn:pos.column});
      const m=text.match(/([A-Za-z_]\w*)\s*\(([^()]*)$/);if(!m)return {value:{signatures:[],activeSignature:0,activeParameter:0},dispose(){}};
      const name=m[1].split('.').pop(),spec=signatures[name]||(()=>{const row=pandasMethods.find(x=>x[0]===name);return row?{label:row[1],documentation:row[2],params:(row[1].match(/\((.*)\)/)?.[1]||'').split(/,\s*/).filter(Boolean)}:null;})();
      if(!spec)return {value:{signatures:[],activeSignature:0,activeParameter:0},dispose(){}};
      const active=(m[2].match(/,/g)||[]).length;
      return {value:{signatures:[{label:spec.label,documentation:spec.documentation,parameters:spec.params.map(label=>({label,documentation:label}))}],activeSignature:0,activeParameter:Math.min(active,Math.max(0,spec.params.length-1))},dispose(){}};
    }
  });
  document.addEventListener('reharsh:python-frames',e=>{pythonFrames=e.detail||{};});
  window.addEventListener('reharsh:monaco-ready',()=>{pythonFrames=window.__RH_PYTHON_FRAMES__||pythonFrames;});
}
async function boot(){
  const sql=document.getElementById('sql-editor'),py=document.getElementById('pd-editor');if(!sql&&!py)return;
  try{await loadLoader();await monacoReady();defineReHarshThemes();registerCompletions();window.ReHarshEditors={sql:mount(sql,'sql','310px'),python:mount(py,'python','360px'),setTheme:t=>monaco.editor.setTheme(t==='light'?'reharsh-light':'reharsh-dark')};window.ReHarshDiagnostics?.attachMonaco?.(window.ReHarshEditors);
    document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>setTimeout(()=>{window.ReHarshEditors?.sql?.layout();window.ReHarshEditors?.python?.layout();},80)));
    window.dispatchEvent(new CustomEvent('reharsh:monaco-ready'));window.addEventListener('reharsh:theme-change',e=>window.ReHarshEditors?.setTheme(e.detail));window.ReHarshEditors?.setTheme(document.documentElement.dataset.theme||'dark');
  }catch(e){console.error('Monaco editor unavailable:',e);[sql,py].filter(Boolean).forEach(t=>{t.style.display='block';t.removeAttribute('aria-hidden');});const note=document.createElement('div');note.className='rh-monaco-notice';note.textContent='Monaco could not load. The original editor is available; connect to the internet and reload to enable the VS Code-style editor.';document.querySelector('.editor-heading')?.after(note);}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
