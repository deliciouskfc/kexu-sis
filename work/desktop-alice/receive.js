// Explicit paste from a complete Armory card. This fills the planner only.
function receiveCard(text){
 if(!/课序清单|本学期清单|复制本卡文字|课号\s*0[1-9]\s*[A-Z]{2}/.test(text))return false;
 const ctx=current();
 if(ctx.busy||live){toast('请先结束当前任务或退出示例。');return true}
 pause();
 let draft;
 try{
  draft=root.AliceKeXu.api.parseSelection(text);
  if(![...$('qpTerm').options].some(v=>v.value===draft.term)||![...$('qpYear').options].some(v=>Number(v.value)===draft.year))throw Error('本机暂不支持这个学期或入学年。');
  if(draft.codes.filter(c=>/^PED1[12]\d{2}[FM]?$/.test(c)).length>1)throw Error('清单中有多个体育项目，请核对后再粘贴。');
 }catch(e){
  if($('dialog').open && $('dialogError'))$('dialogError').textContent=e.message;
  else toast(e.message);
  return true;
 }
 const load=()=>{
  close();resetSource();major=null;started=true;
  $('qpMajor').value=draft.major;
  $('qpTerm').value=draft.term;
  $('qpYear').value=String(draft.year);
  manual=true;formKey=queryKey();extra=draft.codes.slice();filters=draft.filters;
  $('intake').hidden=true;$('planner').hidden=false;$('dropMask').hidden=true;
  hideSuggestions();showSettings();invalid();render();
  toast('已带入 Alice 清单和时间偏好。点「生成课表」核对当期班次。');
 };
 if(selected().length||study){
  modal('使用 Alice 清单', '<p>'+H(draft.major)+' · '+H(P.termName(draft.term))+' · '+draft.codes.length+' 门</p><p>会替换本次排课设置，保留主界面的预选课表和 SIS 购物车。</p>',[['保留当前设置',close],['带入清单',load,'button primary']]);
 }else load();
 return true;
}
