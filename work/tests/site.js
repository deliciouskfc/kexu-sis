/* Local fixtures, no network or account. */
function fakeSchool(doc, flags={}) {
 const db=[
  {nbr:'1049',code:'CSC1001',section:'L01',tut:['T01','T02'],tn:['1052','1053']},
  {nbr:'1050',code:'CSC1001',section:'L02'},
  {nbr:'2214',code:'MAT1011H',section:'L03'},
  {nbr:'3526',code:'DDA2001',section:'L02',lab:['P01'],ln:['3528']},
  {nbr:'4142',code:'GEB2500',section:'L01',closed:true},
  {nbr:'4610',code:'ENG1001',section:'L01'},
  {nbr:'5510',code:'ACT2111',section:'L01'},
  {nbr:'8770',code:'PHY1001',section:'L01'}
 ];
 const by=n=>db.find(x=>x.nbr===n);
 const state={cart:(flags.old||[]).map(by),actions:[],term:flags.term||'2620',picked:[],status:{},log:[],sub:'',current:null,validated:[],enrolled:[],finalCount:0};
 if(flags.validBefore)for(const c of state.cart)state.status[c.nbr]='√';
 const set=(t,x)=>{doc.body.innerHTML='<h2>CUHK(SZ) | '+(t||'')+'</h2><div>'+x+'</div>'};
 const termText=()=>state.term==='2620'?'2026-27 Term 2':'2026-27 Term 1';
 const label=o=>o.code.replace(/(\d)/,' $1')+'-'+o.section+' ('+o.nbr+')';
 const btn=(id,t,mode='a')=>'<'+mode+' id="'+id+'" href="javascript:void(0)">'+t+'</'+mode+'> ';
 const on=(id,fn)=>{let e=doc.getElementById(id);if(e)e.onclick=ev=>{ev.preventDefault();state.actions.push(id);const f=()=>fn(e);if(flags.slow){let d=doc.createElement('div');d.id='WAIT_win0';d.textContent='wait';doc.body.appendChild(d);setTimeout(()=>{d.remove();f()},flags.slow)}else f()}};
 function terms(){
  const data=flags.single?['2026–27 第二学期']:['2026-27 Term 1','2026-27 Term 2'];
  set('Select Term','<table id="SSR_DUMMY_RECV1$scroll$0">'+data.map((name,i)=>'<tr><td><input type="radio" name="SSR_DUMMY_RECV1$sels$0" id="SSR_DUMMY_RECV1$sels$7$$'+i+'" value="'+i+'"></td><td><span id="TERM_CAR$'+i+'">'+name+'</span></td><td><span id="CAREER$'+i+'">Undergraduate</span></td></tr>').join('')+'</table>'+btn('DERIVED_SSS_SCT_SSR_PB_GO','Continue'));
  on('DERIVED_SSS_SCT_SSR_PB_GO',()=>{
   let ix=doc.querySelector('input:checked').value;
   state.term=flags.wrongTerm?'2610':flags.single||ix==='1'?'2620':'2610';landing();
  });
 }
 function landing(){
  if(flags.resultsLanding){listing('CSC1001');returnLink()}
  else if(flags.searchLanding)search(true);
  else cart();
 }
 function start(){
  if(flags.initialSearch)search(true);
  else if(flags.initialCart)cart();
  else terms();
 }
 function returnLink(){
  const target='CLASS_SRCH_WRK2_SSR_PB_CLOSE';
  const name=flags.cnReturn?'返回注册购物车':'Return&nbsp;to Shopping Cart';
  const box=doc.createElement('div');
  box.innerHTML=flags.tabReturn?btn('DERIVED_SSS_CRT_LINK_ADD_ENRL','Shopping Cart'):
    (flags.noReturn?'':btn(target,name))+
    (flags.duplicateReturn?btn('SECOND_RETURN',name):'')+
    '<span style="display:none">'+btn('HIDDEN_RETURN',name)+'</span>';
  const searchBtn=doc.getElementById('CLASS_SRCH_WRK2_SSR_PB_CLASS_SRCH');
  if(searchBtn)searchBtn.before(box);else doc.body.appendChild(box);
  if(doc.getElementById(target))doc.getElementById(target).setAttribute('href',"javascript:submitAction_win0(document.win0,'CLASS_SRCH_WRK2_SSR_PB_CLOSE');");
  if(flags.badReturn)doc.getElementById(target).href='https://example.org/not-sis';
  on(flags.tabReturn?'DERIVED_SSS_CRT_LINK_ADD_ENRL':target,()=>{
   if(flags.stuckSearch)return;
   if(flags.bounce){terms();return}
   if(flags.driftReturn)state.term='2610';
   cart();
  });
 }
 function cart(msg=''){
  const linked=o=>state.log.find(entry=>entry[0]===o.nbr)?.[1]||'';
  let rows=state.cart.map((o,i)=>'<tr id="trSSR_REGFORM_VW$0_row'+i+'"><td><input type=checkbox id="P_SELECT$'+i+'" '+(state.picked.includes(o.nbr)||flags.precheck&&o.nbr==='8770'&&!state.validated.length?'checked':'')+'></td><td><span id="P_CLASS_NAME$span$'+i+'"><a id="P_CLASS_NAME$'+i+'">'+label(o)+' '+linked(o)+'</a></span></td><td><img alt="Open" src="data:,x"><a id="P_VIEWRESULT$'+i+'">'+(state.status[o.nbr]||'')+'</a></td></tr>').join('');
  const grid='<table id="SSR_REGFORM_VW$scroll$0"><tr><th>Select</th><th>Class</th><th>Status</th></tr>'+rows+'</table>';
  set(termText(),'<p>Enrollment Shopping Cart</p>'+btn('DERIVED_SSS_SCT_SSS_TERM_LINK','Change Term')+'<label>Enter Class Nbr<input type="text" id="DERIVED_REGFRM1_CLASS_NBR$56$"></label>'+btn('DERIVED_REGFRM1_SSR_PB_ADDTOLIST2$125$','Enter')+btn('DERIVED_REGFRM1_SSR_PB_SRCH','Search')+grid+btn('DERIVED_REGFRM1_SSR_PB_DELETE','Delete')+btn('DERIVED_REGFRM1_SSR_VIEW_STAT_RPT','Validate')+btn('DERIVED_REGFRM1_LINK_ADD_ENRL','Enroll')+'<span id="DERIVED_CLSMSG_ERROR_TEXT">'+msg+'</span>');
  if(flags.separateRows)state.cart.forEach((o,i)=>{
   const sel=flags.oldParts?.[o.nbr]||linked(o);
   if(!sel)return;
   const rowLink=doc.getElementById('P_CLASS_NAME$'+i);
   rowLink.textContent=label(o);
   const ids=o.tn||o.ln,parts=o.tut||o.lab;
   const child={...o,section:sel,nbr:flags.wrongChild?'9001':ids[parts.indexOf(sel)]};
   const idx=100+i;
   rowLink.closest('tr').insertAdjacentHTML('afterend','<tr id="trSSR_REGFORM_VW$0_row'+idx+'"><td></td><td><span id="P_CLASS_NAME$span$'+idx+'">'+label(child)+'</span></td><td>Open</td></tr>');
  });
  on('DERIVED_SSS_SCT_SSS_TERM_LINK',terms);
  if(flags.inline){
   const slot=doc.getElementById('DERIVED_REGFRM1_SSR_PB_SRCH');
   doc.querySelector('h2').outerHTML='<h1 id="DERIVED_REGFRM1_SS_TRANSACT_TITLE">Shopping Cart</h1>'+
    '<p>Add Classes to Shopping Cart</p><span id="DERIVED_SASSMSG_SSR_MSG_TEXT$0">The Search by My Requirements feature is not available at this time.</span>'+
    '<span class="SSSKEYTEXT">'+termText()+' | Undergraduate | CUHK(SZ)</span>';
   slot.insertAdjacentHTML('beforebegin','<label><input type="radio" name="source" id="DERIVED_REGFRM1_SSR_CLS_SRCH_TYPE$249$">Class Search</label>'+
    '<label><input type="radio" name="source" checked id="DERIVED_REGFRM1_SSR_CLS_SRCH_TYPE$251$">My Requirements</label>');
   doc.getElementById('DERIVED_REGFRM1_CLASS_NBR$56$').id='DERIVED_REGFRM1_CLASS_NBR';
   doc.getElementById('DERIVED_REGFRM1_SSR_PB_ADDTOLIST2$125$').id='DERIVED_REGFRM1_SSR_PB_ADDTOLIST2$9$';
   if(!state.cart.length)doc.querySelector('table').insertAdjacentHTML('beforeend','<tr id="trSSR_REGFORM_VW$0_row1"><td><span id="P_NO_CLASSES$span$0">Your enrollment shopping cart is empty.</span></td></tr>');
   doc.body.insertAdjacentHTML('beforeend','<img id="imgCaptcha" src="data:,x" width=38 height=16 alt=""> <a>Change to Audio</a> <a>Refresh</a> <input id="inputValue" type="text" value="PRIVATE_TEST_ONLY">');
   if(flags.otherPrompt)doc.body.insertAdjacentHTML('beforeend','<input id="verificationCode">');
  }
  if(flags.banner){
   doc.querySelector('h2').outerHTML='<span id="DERIVED_REGFRM1_SSR_STDNTKEY_DESCR$5$">'+termText()+' | '+flags.banner+' | CUHK(SZ)</span>';
  }
  if(flags.emptyRow&&!state.cart.length)doc.querySelector('table').insertAdjacentHTML('beforeend','<tr><td><span id="P_CLASS_NAME$0">Your shopping cart is empty.</span></td></tr>');
  if(flags.extraBox)doc.querySelector('table').insertAdjacentHTML('beforeend','<tr><td><input type=checkbox checked id="P_SELECT$9"></td><td>Unknown</td></tr>');
  if(flags.oldDetail)state.cart.forEach((o,i)=>on('P_CLASS_NAME$'+i,()=>{
    set(termText(),'<h2>Class Details</h2><table><tr><td id="SSR_CLS_DTL_WRK_CLASS_NAME">'+label(o)+'</td></tr><tr><td id="SSR_CLS_DTL_WRK_CLASS_NAME$1">CSC 1001-'+flags.oldDetail+' (1053)</td></tr></table>');
  }));
  on(flags.inline?'DERIVED_REGFRM1_SSR_PB_ADDTOLIST2$9$':'DERIVED_REGFRM1_SSR_PB_ADDTOLIST2$125$',()=>pick(by(doc.getElementById(flags.inline?'DERIVED_REGFRM1_CLASS_NBR':'DERIVED_REGFRM1_CLASS_NBR$56$').value)));
  on('DERIVED_REGFRM1_SSR_PB_SRCH',()=>{
   if(flags.inline&&!doc.getElementById('DERIVED_REGFRM1_SSR_CLS_SRCH_TYPE$249$').checked)throw Error('Must choose Class Search');
   search(!!flags.inline);
  });
  const selected=()=>state.cart.filter((_,i)=>doc.getElementById('P_SELECT$'+i).checked).map(x=>x.nbr);
  on('DERIVED_REGFRM1_SSR_VIEW_STAT_RPT',()=>{
   state.validated=selected();state.picked=selected();
   for(const n of state.validated)state.status[n]=flags.fail===n?'× 时间冲突':flags.noResponse?'':'√';
   if(flags.noResponse)return;
   if(flags.vr)validationReport();else if(flags.report)resultsReport(false);else cart();
  });
  on('DERIVED_REGFRM1_LINK_ADD_ENRL',()=>{state.enrolled=selected();if(flags.captcha)challenge();else final()});
  on('DERIVED_REGFRM1_SSR_PB_DELETE',()=>{throw Error('Forbidden delete')});
 }
 function validationReport(){
  const list=state.validated.map(n=>by(n)).reverse();
  if(flags.vr==='missing')list.pop();
  if(flags.vr==='extra')list.push(by('8770'));
  if(flags.vr==='duplicate')list[1]=list[0];
  if(flags.vr==='different')list[0]=by('8770');
  const results=list.map((o,i)=>{
   const problem=flags.fail===o.nbr;
   const desc=o.code.replace(/(\d)/,' $1');
   const message=problem?'Enrollment Requisites are not met. For test students.':flags.vr==='unknown'?'Awaiting review.':'OK to Add.';
   const status=problem||flags.vr==='negative'?'Error':'Success';
   return '<tr id="trSSR_REGFORM_VR$0_row'+(i+1)+'"><td>'+desc+'</td><td>'+message+'</td><td><img alt="'+status+'" src="data:,status"></td></tr>';
  }).join('');
  set('Shopping Cart','<p>Add Classes to Shopping Cart</p><p>View the following status report for enrollment confirmations and errors:</p>'+
   '<div>OK to Add Potential Problem <img alt="Success" src="data:,tick"><img alt="Error" src="data:,cross"></div>'+
   '<table id="SSR_REGFORM_VR$scroll$0"><tr><th>Description</th><th>Message</th><th>Status</th></tr>'+results+'</table>'+
   btn('DERIVED_REGFRM1_SSS_SCHED_PLANNER','Shopping Cart'));
 }
 function search(landing=false){
  const intro=landing?'<a href="#academic">Academic Planning</a> <a href="#cart">Shopping Cart</a>'+
   '<h1>Shopping Cart</h1><h2>Enter Search Criteria</h2><h3>Search for Classes</h3>'+
   '<span class="SSSKEYTEXT">CUHK(SZ) | '+termText()+'</span>'+
   '<p>Select at least 2 search criteria. Click Search to view your search results.</p><h4>Class Search</h4>':
   '<select id="CLASS_SRCH_WRK2_STRM$35$"><option value="2620">2026-27 Term 2</option></select>';
  set(termText(),intro+
   '<label for="SSR_CLSRCH_WRK_SUBJECT$0">Course Subject</label>'+
   '<select id="SSR_CLSRCH_WRK_SUBJECT$0"><option value="">Choose</option>'+[...new Set(db.map(o=>o.code.slice(0,3)))].map(c=>'<option value="'+c+'">'+c+' - Faculty</option>').join('')+'</select>'+
   '<label for="SSR_CLSRCH_WRK_CATALOG_NBR$1">Course Number</label>'+
   '<select id="SSR_CLSRCH_WRK_SSR_EXACT_MATCH1$1"><option value="G">greater</option><option value="E">is exactly</option></select><input type="text" id="SSR_CLSRCH_WRK_CATALOG_NBR$1">'+
   '<label for="SSR_CLSRCH_WRK_ACAD_CAREER$2">Course Career</label>'+
   '<select id="SSR_CLSRCH_WRK_ACAD_CAREER$2"><option value="">career</option><option value="UG">Undergraduate</option><option value="TPG">Taught postgraduate</option></select>'+
   '<label><input id="SSR_CLSRCH_WRK_SSR_OPEN_ONLY$3" type=checkbox checked>Show Open Classes Only</label>'+
   '<label><input type=checkbox>Open Entry/Exit Classes Only</label><p>Additional Search Criteria</p>'+
   btn('CLASS_SRCH_WRK2_SSR_PB_CLEAR','Clear')+btn('CLASS_SRCH_WRK2_SSR_PB_CLASS_SRCH','Search'));
  if(landing){
   doc.body.firstElementChild.remove();
   returnLink();
   if(flags.missingField)doc.getElementById('SSR_CLSRCH_WRK_SUBJECT$0').remove();
   if(flags.noSearchTerm)doc.querySelector('.SSSKEYTEXT').remove();
   if(flags.oldError)doc.body.insertAdjacentHTML('beforeend','<span id="DERIVED_CLSMSG_ERROR_TEXT">No classes were found</span>');
  }
  on('CLASS_SRCH_WRK2_SSR_PB_CLASS_SRCH',()=>{
   const get=k=>doc.getElementById(k).value;
   const code=get('SSR_CLSRCH_WRK_SUBJECT$0')+get('SSR_CLSRCH_WRK_CATALOG_NBR$1');
   if(get('SSR_CLSRCH_WRK_ACAD_CAREER$2')!=='UG'||get('SSR_CLSRCH_WRK_SSR_EXACT_MATCH1$1')!=='E'||doc.getElementById('SSR_CLSRCH_WRK_SSR_OPEN_ONLY$3').checked)throw Error('bad search');
   if(flags.over50||flags.unsaved){
    const prompt=flags.unsaved?'You have unsaved data for this transaction. Click OK to go back, or cancel to discard your changes.':'Your search will return over 50 classes, would you like to continue?';
    set('','<span id="DERIVED_SSE_DSP_SSR_MSG_TEXT">'+prompt+'</span>'+btn('#ICSave','OK','button')+btn('#ICCancel','Cancel','button'));
    on('#ICSave',()=>listing(code));on('#ICCancel',()=>{throw Error('Unexpected cancel')});
   }else listing(code);
  });
 }
 function teacherGrid(o,i){
  if(!flags.teachers)return '';
  const ix=i+7;
  const teacher=flags.teachers[o.nbr]||'TBA';
  return '<span id="SSR_CLSRCH_MTG1$scroll$'+i+'"><span id="MTG_DAYTIME$'+ix+'">We 10:30 - 11:50</span><span id="MTG_INSTR$'+ix+'">'+teacher+'</span></span>';
 }
 function listing(code,expanded=false){
  const rows=db.filter(o=>o.code===code);const show=flags.pages&&!expanded?rows.slice(0,1):rows;
  if(!rows.length){doc.body.insertAdjacentHTML('beforeend','<span id="DERIVED_CLSMSG_ERROR_TEXT">搜索未返回与指定标准匹配的结果。</span>');return}
  set(termText(),'<span id="DERIVED_CLSRCH_DESCR200$0">'+(flags.wrongHeading?'FAK 9999':code.replace(/(\d)/,' $1'))+' - Title</span><div id="$ICField106$scroll$0">'+
   (rows.length>show.length?'<span class="PSGRIDCOUNTER">1-1/2</span>'+btn('$ICField106$fviewall$0','View All'):'')+
   show.map((o,i)=>'<p><a id="DERIVED_CLSRCH_SSR_CLASSNAME_LONG$'+i+'">'+o.section+'-LEC('+o.nbr+')</a><span id="win0divDERIVED_CLSRCH_SSR_STATUS_LONG$'+i+'"><img alt="'+(o.closed?'Closed':'Open')+'" src="data:,x"></span>'+teacherGrid(o,i)+btn('CLASS_SRCH_WRK2_SSR_PB_SELECT$'+i,'选择课程')+'</p>').join('')+'</div>');
  on('$ICField106$fviewall$0',()=>listing(code,true));
  if(flags.returnOnResults)returnLink();
  if(flags.duplicateBack){
   returnLink();
   doc.body.insertAdjacentHTML('beforeend',btn('CLASS_SRCH_WRK2_SSR_PB_CLOSE$44$','Return to Shopping Cart'));
  }
  if(flags.relatedMismatch&&code==='CSC1001')doc.body.insertAdjacentHTML('beforeend','<a id="DERIVED_CLSRCH_SSR_CLASSNAME_LONG$8">T02-TUT(8899)</a>');
  show.forEach((o,i)=>on('CLASS_SRCH_WRK2_SSR_PB_SELECT$'+i,()=>pick(o)));
 }
 function pick(o){
  if(!o){cart('Invalid class number');return}
  state.current=o;state.related='';
  if(o.tut||o.lab){
   let values=o.tut||o.lab,numbers=o.tn||o.ln;
   set(termText(),'<span id="DERIVED_CLS_DTL_DESCR200">'+o.code+' - Test</span><div>Select '+(o.tut?'Tutorial':'Laboratory')+' Section (Required)<div><table id="SSR_CLS_TBL_R1$scroll$0">'+values.map((s,i)=>'<tr><td><input type=radio id="SSR_CLS_TBL_R1$sels$3$$'+i+'" name="SSR_CLS_TBL_R1$sels$0" value="'+s+'"></td><td id="SSR_CLS_TBL_R1_RELATE_CLASS_NBR$'+i+'">'+numbers[i]+'</td><td>'+s+'-'+(o.tut?'TUT':'LAB')+'</td></tr>').join('')+'</table></div></div>'+btn('DERIVED_CLS_DTL_NEXT_PB','下一项'));
   on('DERIVED_CLS_DTL_NEXT_PB',()=>{state.related=doc.querySelector('input:checked').value;options()});
   if(flags.noisy){
    doc.getElementById('DERIVED_CLS_DTL_DESCR200').outerHTML='<span id="DERIVED_CLS_DTL_DESCR1">'+o.code.replace(/(\d)/,' $1')+' - Teaching Class</span><div>Lecture selected: Section '+o.section+'</div>';
    doc.querySelector('table').insertAdjacentHTML('afterbegin','<thead><tr><th>Status</th></tr></thead>');
    for(const r of doc.querySelectorAll('tbody tr'))r.insertAdjacentHTML('beforeend','<td>Staff</td><td><img src="data:,x" alt="'+(flags.closedRelated?'Closed':'Open')+'"></td>');
   }
  }else options();
 }
 function options(){
  const o=flags.wrongDetail?db[4]:state.current;
  set(termText(),'<h2>Enrollment Preferences</h2><span id="DERIVED_CLS_DTL_DESCR200">'+o.code.replace(/(\d)/,' $1')+' - Example Course</span><table><tr><td id="SSR_CLS_DTL_WRK_CLASS_NAME">'+label(o)+'</td></tr></table><label>Wait list if class is full<input type="checkbox" id="DERIVED_CLS_DTL_SSR_WAIT_LIST$103$"></label>'+btn('DERIVED_CLS_DTL_NEXT_PB$280$','Next'));
  on('DERIVED_CLS_DTL_NEXT_PB$280$',()=>{
   if(flags.stall)return;
   state.log.push([o.nbr,state.related,doc.querySelector('input[type=checkbox]').checked]);
   if(!flags.notAdded)state.cart.push(o);
   if(flags.afterSearch)search(true);else cart(flags.notAdded?'SIS 未允许加入':'');
  });
  if(flags.wrongNbr)doc.getElementById('SSR_CLS_DTL_WRK_CLASS_NAME').textContent=label(o).replace('('+o.nbr+')','(9900)');
  if(flags.noisy){
   doc.getElementById('DERIVED_CLS_DTL_DESCR200').outerHTML='<span id="DERIVED_CLS_DTL_DESCR2">'+o.code.replace(/(\d)/,' $1')+' - Example Course</span><div>Registration conditions include ABC 1001 and ABC 1001T.</div>';
   doc.getElementById('SSR_CLS_DTL_WRK_CLASS_NAME').outerHTML='<td><span id="DERIVED_CLS_DTL_CLASS_SECTION$0">'+(flags.wrongSection?'L99':o.section)+'</span></td><td>Instructor</td><td>2027/01/04</td>';
  }
  if(flags.currentTermChanged)doc.querySelector('h2').textContent='2026-27 Term 1';
  if(flags.extraRequired)doc.body.insertAdjacentHTML('beforeend','<input type="text" required>');
  if(flags.noWait)doc.querySelector('input[type=checkbox]').remove();
  if(flags.waitDefault&&!flags.noWait)doc.querySelector('input[type=checkbox]').checked=true;
 }
 function challenge(){set(termText(),'<label>请输入验证码<input id="captcha"></label>'+btn('human','本人验证'));on('human',final)}
 function final(){
  const list=flags.extraFinal?[...state.enrolled,'8770']:state.enrolled;
  set(termText(),'<p>Confirm classes</p><table>'+list.map((n,i)=>'<tr><td id="P_CLASS_NAME$'+i+'">'+label(by(n))+'</td></tr>').join('')+'</table>'+btn('DERIVED_REGFRM1_SSR_PB_SUBMIT','Finish Enrolling'));
  on('DERIVED_REGFRM1_SSR_PB_SUBMIT',()=>{state.finalCount++;resultsReport(true)});
 }
 function resultsReport(registered){
  const list=registered?state.enrolled:state.validated;
  set(termText(),'<p>'+(registered?'Registration Results':'Validation Results')+'</p><table>'+list.map(n=>'<tr><td>'+label(by(n))+'</td><td>'+(registered?'Successfully enrolled':state.status[n])+'</td></tr>').join('')+'</table>');
 }
 start();return {state,cart,terms,final,by,start};
}
if(typeof module!=='undefined')module.exports=fakeSchool;
