/* Test only. Not compiled into KeXu-SIS.exe. */
using System;
using System.Text;
using System.IO;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
namespace KeXu {
internal sealed partial class School {
 async Task InstallFixtures(CoreWebView2 core){
#if !PUBLICCHECK
  string js=File.ReadAllText(@"work\tests\site.js");
  var html="<!doctype html><meta charset='utf-8'><body><script>"+js+"\nwindow.fixture=fakeSchool(document,{searchLanding:true,inline:true,returnOnResults:true,teachers:{2214:'Chen Li<br>叶青',1049:'周天',3526:'金舟'}});</script></body>";
  var portal="<!doctype html><meta charset='utf-8'><body><a href='#signout'>Sign out</a><iframe name='TargetContent' id='ptifrmtgtframe' width='900' height='680' src='"+Cart.Replace("/psp/","/psc/")+"'></iframe></body>";
  string listFrame="<!doctype html><meta charset='utf-8'><body><span class='SSSKEYTEXT'>2026-27 Term 2 | Undergraduate</span>";
  string[] names={"CSC 1001","DDA 2001"}, states={"Enrolled","Wait Listed"};
  for(int i=0;i<names.Length;i++){
   listFrame+="<table><tr><td>"+names[i]+" - Test</td></tr><tr><td><table id='SSR_DUMMY_RECVW$scroll$"+i+"'><tr><th>Status</th><th>Units</th></tr><tr><td>"+states[i]+"</td><td>3</td></tr></table>"+
    "<table id='CLASS_MTG_VW$scroll$"+i+"'><tr><th>Class Nbr</th><th>Section</th></tr><tr><td>"+(i==0?"1050":"3526")+"</td><td>L02</td></tr></table></td></tr></table>";
  }
  listFrame+="</body>";
  string listPortal=portal.Replace(Cart.Replace("/psp/","/psc/"),Schedule.Replace("/psp/","/psc/"));
  core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
  core.WebResourceRequested+=(s,e)=>{
   bool frame=e.Request.Uri.Contains("/psc/");
   bool ok=frame||e.Request.Uri.Contains("/psp/");
   bool list=e.Request.Uri.Contains("SSR_SSENRL_LIST.GBL");
   var body=ok?(list?(frame?listFrame:listPortal):(frame?html:portal)):"";
   e.Response=core.Environment.CreateWebResourceResponse(new MemoryStream(Encoding.UTF8.GetBytes(body)),ok?200:404,ok?"OK":"Not Found","Content-Type: text/html; charset=utf-8");
  };
#endif
  await Task.Delay(1);
 }
 public async Task<string> CheckSchool(){
  if(!Ready)return "not-ready";
#if PUBLICCHECK
  var core=web.CoreWebView2;
  string state="pending";
  for(int i=0;i<55;i++){
   await Task.Delay(500);
   if(network)return "network "+networkMessage;
   if(blocked)return "blocked";
   if(isLoading)continue;
   Uri u;if(!Uri.TryCreate(core.Source,UriKind.Absolute,out u))continue;
   var host=u.Host;
   if(!Allowed(u))continue;
   string source=await core.ExecuteScriptAsync("(()=>({signIn:!!document.querySelector('input[type=email],input[type=password],#userNameInput'),lang:Array.from(document.querySelectorAll('a.link_btn')).map(a=>a.pathname),title:document.title.slice(0,70),hasFrame:!!document.querySelector('iframe')}))()");
   state=host+u.AbsolutePath+" "+source;
   if(source.Contains("\"signIn\":true")||i>8&&host=="sts.cuhk.edu.cn"||i>14&&host=="sis.cuhk.edu.cn")return state+" attempted "+signinAttempts+" choice "+signInPage;
  }
  return state;
#else
  return await web.CoreWebView2.ExecuteScriptAsync("(()=>{const s=document.querySelector('iframe').contentWindow.fixture.state;return [s.actions.filter(v=>v==='CLASS_SRCH_WRK2_SSR_PB_CLOSE').length,s.log.length,s.validated.length,s.finalCount]})()");
#endif
 }
#if !PUBLICCHECK
 public async Task SimulatePerson(){
  var clean=await web.CoreWebView2.ExecuteScriptAsync("(()=>{const w=document.querySelector('iframe').contentWindow;if(w.fixture.state.actions.includes('DERIVED_REGFRM1_LINK_ADD_ENRL'))return false;w.document.getElementById('DERIVED_REGFRM1_LINK_ADD_ENRL').click();return true})()");
  if(clean!="true")throw new Exception("Unexpected automatic Enroll with inline challenge.");
 }
#endif
}
internal sealed partial class MainForm {
 System.Windows.Forms.Form qaOwner;
 void CreateTestOwner(){
  qaOwner=new System.Windows.Forms.Form{ShowInTaskbar=false,Opacity=0,Text="KeXu page test",
    StartPosition=System.Windows.Forms.FormStartPosition.Manual,Width=1260,Height=900,Left=42,Top=54};
  qaOwner.Show();
  aliceWindow=qaOwner.Handle;
  alicePid=System.Diagnostics.Process.GetCurrentProcess().Id;
  FormClosed+=(s,e)=>qaOwner.Close();
 }
 async Task CheckAlicePage(string log){
  await WaitFor("document.body.classList.contains('alicePage') && !document.getElementById('alicePageTools').hidden");
  System.Drawing.Rectangle area;
  bool ownerReady=TryArea(out area);
  if(!docked||!ownerReady||Bounds!=area||ReadWindowOwner(Handle,OwnerIndex)!=aliceWindow)throw new Exception("Page positioning: docked="+docked+" ready="+ownerReady+" bounds="+Bounds+" area="+area+" owner="+(ReadWindowOwner(Handle,OwnerIndex)==aliceWindow));
  File.AppendAllText(log,"Initial owner bounds OK\n");
  await CaptureWindow("native-page");
  qaOwner.Width=1142;qaOwner.Height=835;qaOwner.Left+=9;
  await Task.Delay(330);
  if(!TryArea(out area)||Bounds!=area)throw new Exception("Page did not follow resize.");
  await Eval("document.getElementById('aliceWindow').click()");
  await WaitFor("document.getElementById('aliceWindow').dataset.mode==='dock'");
  if(docked||!ShowInTaskbar)throw new Exception("Independent window mode failed");
  await Eval("document.getElementById('aliceWindow').click()");
  await WaitFor("document.getElementById('aliceWindow').dataset.mode==='float'");
  if(!docked||Bounds!=area||ReadWindowOwner(Handle,OwnerIndex)!=aliceWindow)throw new Exception("Re-docking failed");
  await Eval("document.getElementById('aliceBack').click()");
  await Task.Delay(220);
  if(Visible||!pageHidden)throw new Exception("Page should be hidden when back");
  File.AppendAllText(log,"Float, re-dock, resize and return OK\n");
  await WaitFor("!document.getElementById('planner').hidden");
  await WaitFor("document.getElementById('qpMajor').value==='金融工程' && document.getElementById('qpEarly').checked && document.getElementById('qpFriday').checked && document.getElementById('qpOther').textContent.includes('MAT1002')");
  if(!Visible||pageHidden||school!=null||Armed)throw new Exception("Bad resume state.");
  await CaptureWindow("native-page-planner");
  File.AppendAllText(log,"Planner draft and settings OK\n");
  await WaitFor("!document.getElementById('lateSpace').hidden && document.getElementById('planner').hidden");
  if(school!=null||Armed)throw new Exception("Late Add opened SIS without explicit action");
  await CaptureWindow("native-page-late");
  File.AppendAllText(log,"Late Add opened without SIS\nExit 0\n");
  Close();
 }
 async Task<string> Eval(string script){return await ui.CoreWebView2.ExecuteScriptAsync(script);}
 async Task WaitFor(string expr,int rounds=80){
  for(int i=0;i<rounds;i++){if(await Eval("Boolean("+expr+")")=="true")return;await Task.Delay(170);}
  throw new Exception("Timeout "+expr+" "+await Eval("document.body.innerText.slice(-480)"));
 }
 async Task CaptureWindow(string file){using(var fs=File.Create(@"work\qa\"+file+".png"))await ui.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,fs);}
 async Task Acceptance(){
#if PUBLICCHECK
  string log=@"work\qa\public-status.txt";
#else
  string log=@"work\qa\accept-status.txt";
#endif
  File.WriteAllText(log,"Starting\n");
  try{
   await WaitFor("document.querySelector('#connect')&&document.querySelector('#run').textContent&&typeof SisRun==='function'");
   File.AppendAllText(log,"Renderer loaded "+await Eval("JSON.stringify([innerWidth,innerHeight,document.body.scrollWidth,document.body.scrollHeight,devicePixelRatio,screen.availWidth,screen.availHeight])")+"\n");
   if(Start.AlicePage){await CheckAlicePage(log);return;}
#if PUBLICCHECK
   await EnsureSchool();school.Navigate(true);var actual=await school.CheckSchool();
   File.AppendAllText(log,"Public sign-in "+actual+"\n");
   if(!actual.Contains("signIn\":true")&&!actual.Contains("sts.cuhk.edu.cn"))ExitCode=2;
#else
   if(Start.LateStart){
    await WaitFor("!document.getElementById('lateSpace').hidden && document.querySelectorAll('.laRow').length===3");
    if(Armed||school!=null||await Eval("document.querySelector('#stop').hidden")!="true")throw new Exception("Late import auto-started.");
    await Eval("document.querySelector('#lateRead').click()");
    await WaitFor("!document.getElementById('lateActions').hidden && document.getElementById('lateWork').hidden");
    string selection=await Eval("Array.from(document.querySelectorAll('#lateRows input:checked'),r=>r.closest('article').dataset.laCode)");
    if(selection!="[\"MAT1011H\"]"||Armed)throw new Exception("Unexpected missing items "+selection);
    File.AppendAllText(log,"Late Add excluded existing other lecture and waitlisted course. Only "+selection+"\n");
    await CaptureWindow("native-late");
    await Eval("document.querySelector('#lateRun').click()");
    await WaitFor("document.querySelector('#lateWork').hidden && document.getElementById('lateStatus').textContent.includes('验证通过 1 门')",230);
    string observed=await school.CheckSchool();
    if(Armed||observed!="[1,1,1,0]")throw new Exception("Unexpected write set "+observed);
    if(await Eval("document.querySelectorAll('.laRow').length===3&&document.querySelector('#lateMode').value==='validate'")!="true")throw new Exception("Lost plan.");
    File.AppendAllText(log,"Late Add WebView [returned,added,validated,registered] "+observed+"\n");
    await CaptureWindow("native-late-verified");
    File.AppendAllText(log,"Exit 0\n");Close();return;
   }
   if(Start.CheckCart){
    await WaitFor("document.querySelector('#stage').textContent.includes('本次仅检查')&&document.querySelector('#stop').hidden",160);
    string initialRead=await school.CheckSchool();
    if(Armed||initialRead!="[1,0,0,0]"||await Eval("document.querySelectorAll('.course').length!==2 || document.querySelector('#mode').value!=='validate' || document.querySelector('#run').disabled")!="false")throw new Exception("Read-only check did not leave the plan ready.");
    File.AppendAllText(log,"Read-only startup verified "+initialRead+"\n");
    File.AppendAllText(log,"Exit 0\n");Close();return;
   }
   if(!String.IsNullOrEmpty(Start.Initial)){
    await WaitFor("document.querySelectorAll('.course').length===3 && !document.getElementById('loaded').hidden");
    if(await Eval("document.querySelector('#stop').hidden")!="true")throw new Exception("An OCR file must not auto-start.");
    File.AppendAllText(log,"Windows open-with file loaded, OCR review required\n");
    await Eval("document.querySelector('#reset').click();document.querySelector('#dialogActions .primary').click()");
   }
   await CaptureWindow("native");
   await Eval("document.querySelector('#sample').click();document.querySelector('#run').click()");
   await WaitFor("document.querySelectorAll('.good.chip').length===4&&document.querySelector('#stop').hidden");
   await CaptureWindow("native-demo");File.AppendAllText(log,"Demo OK\n");
   await Eval("document.querySelector('#sample').click();document.querySelector('#auto').checked=false");
   foreach(string name in new[]{"input.xlsx","teachers.xlsx","ocr.png"}){
    if(name=="teachers.xlsx"&&!File.Exists(Path.Combine(@"work\qa",name)))continue;
    var raw=Convert.ToBase64String(File.ReadAllBytes(@"work\qa\"+name));
    var js="(()=>{const f=new File([Uint8Array.from(atob('"+raw+"'),c=>c.charCodeAt(0))],'"+name+"');let d=new DataTransfer();d.items.add(f);document.dispatchEvent(new DragEvent('drop',{dataTransfer:d,bubbles:true}))})()";
    await Eval(js);await WaitFor("document.getElementById('fileName').textContent==='"+name+"'");
    var rows=await Eval("document.querySelectorAll('.course').length");
    File.AppendAllText(log,name+" loaded "+rows+"\n");if(rows!=(name=="ocr.png"?"3":"1"))throw new Exception(name+" issue");
    if(name=="teachers.xlsx"){
     var expected=await Eval("['讲课老师 Liu, Mei','辅导老师 叶青','实验老师 林知夏'].every(text=>document.querySelector('#cards').textContent.includes(text)) && document.querySelector('#stop').hidden");
     if(expected!="true")throw new Exception("New XLSX instructor columns missing.");
     File.AppendAllText(log,"Native Excel import preserved all three teachers\n");
    }
   }
   await Eval("document.querySelector('#auto').checked=true;let d=new DataTransfer();d.items.add(new File(['学期,课程代码,讲课班,班号,辅导班,实验班,老师\\n2620,CSC1001,L01,,T02,,周天\\n2620,MAT1011H,L03,2214,,,叶青\\n2620,DDA2001,L02,,,P01,金舟'],'plan.txt'));document.dispatchEvent(new DragEvent('drop',{dataTransfer:d,bubbles:true}));");
   await WaitFor("document.querySelector('#fileName').textContent==='plan.txt'&&!document.querySelector('#stop').hidden");
   if(await Eval("document.querySelector('#cards').textContent.includes('叶青') && document.querySelector('#cards').textContent.includes('金舟')")!="true")throw new Exception("Instructor pins dropped during file import.");
    File.AppendAllText(log,"Countdown and instructor pins OK\n");
   await WaitFor("document.querySelector('#stop').hidden",320);
   await CaptureWindow("native-complete");var list=await Eval("JSON.stringify(Array.from(document.querySelectorAll('.chip'),x=>x.textContent))");
   File.AppendAllText(log,"Steps "+list+" "+await Eval("document.querySelector('#stage').textContent")+"\n");
   string first=school==null?"missing":await school.CheckSchool();
   File.AppendAllText(log,"WebView [returned,added,validated,registered] "+first+"\n");
   if(first!="[1,3,3,0]")throw new Exception("Expected exactly one return to cart before class search and validation.");
   if(await Eval("document.querySelectorAll('.good.chip').length")!="3")throw new Exception("WebView cart acceptance failed");
   await Eval("document.querySelector('#auto').checked=false;let choice=document.querySelector('#mode');choice.value='register';choice.dispatchEvent(new Event('change'));");
   if(await Eval("document.getElementById('run').disabled")!="true")throw new Exception("Registration was not held before consent.");
   await Eval("document.querySelector('#consent').click();document.querySelector('#run').click()");
   await WaitFor("document.querySelector('#stage').textContent.includes('点击 Enroll')",240);
   if(await school.CheckSchool()!="[4,3,3,0]")throw new Exception("Reconfirm each instructor, leave inline verification to a person.");
   File.AppendAllText(log,"Inline Enroll left for manual action\n");
   await school.SimulatePerson();
   await WaitFor("document.querySelector('#stop').hidden && Array.from(document.querySelectorAll('.chip')).length===3",380);
   var end=await Eval("Array.from(document.querySelectorAll('.chip')).every(el=>el.textContent==='注册成功') && document.querySelector('#mode').value==='validate' && !document.querySelector('#consent').checked");
   File.AppendAllText(log,"Authorized simulated registration and consent reset "+end+" "+await Eval("document.querySelector('#stage').textContent")+"\n");
   if(end!="true"||Armed)throw new Exception("One-shot consent guard failed.");
   string second=school==null?"missing":await school.CheckSchool();
   File.AppendAllText(log,"WebView resumed [returned,added,validated,registered] "+second+"\n");
   if(second!="[4,3,3,1]")throw new Exception("Cart resume failed or registration repeated.");
   await Eval("document.getElementById('privacy').click();document.querySelector('#dialogActions .remove').click()");
   await WaitFor("document.querySelector('#privacyStatus').textContent.includes('已清除')");
   File.AppendAllText(log,"Session clear OK\n");
#endif
  }catch(Exception ex){
   File.AppendAllText(log,ex.ToString()+"\n");ExitCode=1;
  }
  File.AppendAllText(log,"Exit "+ExitCode+"\n");Close();
 }
}
}
