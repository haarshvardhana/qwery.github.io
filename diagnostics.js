/* Re-Harsh diagnostics: clear explanations + Monaco markers. */
(()=>{
 const editors={};
 const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function attachMonaco(map){Object.assign(editors,map||{});}
 function clear(lang){const e=editors[lang];if(e&&window.monaco?.editor&&e.getModel())window.monaco.editor.setModelMarkers(e.getModel(),'reharsh-diagnostics',[]);}
 function mark(lang,line,column=1,message='Check this line',severity='error'){
  const e=editors[lang];if(!e||!window.monaco)return;
  const model=e.getModel(),ln=Math.max(1,Math.min(Number(line)||1,model.getLineCount())),col=Math.max(1,Math.min(Number(column)||1,model.getLineMaxColumn(ln)));
  monaco.editor.setModelMarkers(model,'reharsh-diagnostics',[{startLineNumber:ln,startColumn:col,endLineNumber:ln,endColumn:Math.min(model.getLineMaxColumn(ln),col+1),message,severity:severity==='warning'?monaco.MarkerSeverity.Warning:monaco.MarkerSeverity.Error,source:'Re-Harsh'}]);
  e.revealLineInCenter(ln);e.focus();
 }
 function sqlReason(message){const m=String(message||'');const low=m.toLowerCase();
  if(/aggregate functions are not allowed in where|aggregate.*where/.test(low))return ['Aggregate function used in WHERE','WHERE filters individual rows before grouping. Aggregate functions such as SUM and AVG are evaluated after GROUP BY.','Move the aggregate condition into HAVING.'];
  if(/column .* does not exist/.test(low))return ['Unknown column name','PostgreSQL cannot find the column you referenced in the selected table or query scope.','Check the spelling, table alias, and available columns in the schema panel.'];
  if(/relation .* does not exist/.test(low))return ['Table or relation not found','The table name is not available in the current database schema.','Check the table name and whether the required table is part of this practice dataset.'];
  if(/syntax error/.test(low))return ['SQL syntax error','The SQL parser could not understand this part of the statement. Common causes include a missing comma, quote, parenthesis, or keyword in the wrong position.','Inspect the highlighted line and the token immediately before the reported position.'];
  if(/must appear in the group by|must be in the group by/.test(low))return ['Column missing from GROUP BY','A selected column is neither aggregated nor included in the GROUP BY clause.','Add the column to GROUP BY or apply an aggregate function to it.'];
  if(/ambiguous/.test(low))return ['Ambiguous column reference','More than one table in the query has a column with this name.','Qualify the column with its table name or alias, such as s.customer_id.'];
  return ['Query execution failed','PostgreSQL returned an error. Read the database message below for the exact reason.','Check the highlighted location, table aliases, data types, and clause order.'];
 }
 function pythonReason(message){const m=String(message||'');const low=m.toLowerCase();
  if(/syntaxerror/.test(low))return ['Python syntax error','Python could not parse the code. This usually means an unmatched bracket, missing colon, missing comma, or incorrectly closed string.','Check the highlighted line and the line immediately above it.'];
  if(/nameerror/.test(low))return ['Name is not defined','The variable or function name has not been created in the current Python session, or its spelling differs.','Check spelling and run the cell that defines the name first.'];
  if(/keyerror/.test(low))return ['Column or key not found','Pandas could not find the requested label in the DataFrame or Series.','Inspect df.columns and check capitalization, spaces, and spelling.'];
  if(/attributeerror/.test(low))return ['Unsupported attribute or method','The object does not have the attribute or method used in this expression.','Check the object type and the method name. A DataFrame and a Series do not always expose the same methods.'];
  if(/typeerror/.test(low))return ['Incompatible data types or arguments','Python received a value of a type that the operation or function does not accept.','Inspect the involved values and their dtypes. Convert values explicitly when appropriate.'];
  if(/indentationerror|taberror/.test(low))return ['Indentation problem','Python requires consistent indentation to define code blocks.','Use consistent spaces, and align statements belonging to the same block.'];
  if(/zerodivisionerror/.test(low))return ['Division by zero','The expression attempted to divide by zero.','Check the denominator and handle zero values before dividing.'];
  return ['Python execution failed','The Python runtime stopped because of an exception. The traceback below contains the specific exception and message.','Read the final traceback line first, then inspect the highlighted line and the values used there.'];
 }
 function panel(lang,title,detail,suggestion,line){return `<section class="rh-diagnostic-card"><header><span class="rh-diagnostic-icon">!</span><div><b>${escapeHTML(title)}</b><small>${line?`Line ${line} · `:''}${lang==='sql'?'PostgreSQL diagnostic':'Python / Pandas diagnostic'}</small></div></header><p>${escapeHTML(detail)}</p><div class="rh-diagnostic-fix"><b>What to check</b><span>${escapeHTML(suggestion)}</span></div></section>`;}
 function renderError(lang,message,container){const parts=lang==='sql'?sqlReason(message):pythonReason(message);const lineMatch=String(message).match(/(?:line\s+|position\s*[:=]?\s*)(\d+)/i);const line=lineMatch?Number(lineMatch[1]):null;const position=String(message).match(/position\s*[:=]?\s*(\d+)/i);let actualLine=line;
  if(lang==='sql'&&position){const pos=Math.max(0,Number(position[1])-1),src=editors.sql?.getValue?.()||document.getElementById('sql-editor')?.value||'';actualLine=src.slice(0,pos).split('\n').length;}
  if(actualLine)mark(lang,actualLine,1,parts[0]);else clear(lang);
  return panel(lang,parts[0],parts[1],parts[2],actualLine)+`<details class="rh-raw-error"><summary>Technical error details</summary><pre>${escapeHTML(message)}</pre></details>`;
 }
 function renderWrong(lang,reason){let title='Output does not match the expected answer',detail=reason,suggestion='Compare the requested columns, filtering conditions, grouping level, sorting, and calculations with the question.';
  if(/column mismatch|column names|column order/i.test(reason)){title='Result columns do not match';detail=reason;suggestion='Check column names, aliases, selected columns, and their order.';}
  else if(/expected .* rows|returned .* rows/i.test(reason)){title='Wrong number of rows';suggestion='Check your WHERE conditions, joins, grouping, and duplicate handling.';}
  else if(/values differ|rows differ/i.test(reason)){title='Some result values are incorrect';suggestion='Check aggregate formulas, filters, null handling, rounding, and join keys.';}
  clear(lang);return panel(lang,title,detail,suggestion,null);
 }
 window.ReHarshDiagnostics={attachMonaco,clear,mark,renderError,renderWrong};
})();
