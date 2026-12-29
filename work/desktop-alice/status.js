on('aliceCore',()=>{
 const a=window.AliceKeXu.info();
 const details=[
  ['当前状态',a.state==='active'?(a.busy?'正在处理购物车':'运行中'):'已停用'],
  ['插件版本',a.id+' · '+a.version],['内核版本',a.kernel],
  ['本次读取修读计划',a.studied+' 次'],['本次排课计算',a.scheduled+' 次'],
  ['本次核对预选课表',a.parsed+' 次']
 ];
 modal('课序插件','<div class="guide"><dl class="aliceDetails">'+details.map(([key,value])=>'<div><dt>'+H(key)+'</dt><dd>'+H(value)+'</dd></div>').join('')+'</dl><p>当前窗口内置 AL-1S 内核，独立加载课序插件。无需常驻 Alice，也不会读取 Alice 的管理令牌。</p><p>专业修读计划、班次排课、Late Add 比对、加车与验证由插件处理。最终注册单独由桌面程序在本次授权后执行。</p></div>',[['关闭',close,'button primary']]);
});
