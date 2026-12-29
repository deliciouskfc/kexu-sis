using System;
using System.Collections.Generic;
using System.Text;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Drawing;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace KeXu {
internal sealed partial class MainForm:Form {
 readonly WebView2 ui=new WebView2();
 readonly JavaScriptSerializer json=new JavaScriptSerializer {MaxJsonLength=28*1024*1024,RecursionLimit=70};
 CoreWebView2Environment env;
 School school;
 string mode="",stage;
 bool closing,initialRead,opening;
 public int ExitCode=0;
 public bool Armed{get{return mode!="";}}
 public bool IsPlanning{get{return mode=="planner";}}
 public bool IsRoster{get{return mode=="roster";}}
 public bool KeyAllowed(string key){
  if(!Armed||IsRoster)return false;
  if(IsPlanning&&System.Text.RegularExpressions.Regex.IsMatch(key,@"^pick[0-9]{1,3}$"))return true;
  if(mode=="inspect"||mode=="catalog"||IsPlanning){
   if(key=="go"||key=="changeTerm"||key=="returnCart"||key=="all"||System.Text.RegularExpressions.Regex.IsMatch(key,@"^term[0-9]{1,2}$"))return true;
   return (mode=="catalog"||IsPlanning)&&new[]{"findBy","classSearch","find","subject","op","career","searchTerm","catalog","openOnly","search","modify","continueSearch"}.Contains(key);
  }
  return Start.CanWrite()&&(key!="enroll"||mode=="prepare"||mode=="register")&&(key!="finish"||mode=="register");
 }
 public static string Str(Dictionary<string,object> map,string key){object v;return map.TryGetValue(key,out v)&&v is string?(string)v:"";}
 public static bool Bool(Dictionary<string,object> map,string key){object v;return map.TryGetValue(key,out v)&&v is bool&&(bool)v;}
 public MainForm(){
  Text="课序 1.3.0  ·  港中深 SIS 选课助手";StartPosition=FormStartPosition.CenterScreen;
  AutoScaleMode=AutoScaleMode.Dpi;AutoScaleDimensions=new SizeF(96,96);
  Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
  BackColor=Color.FromArgb(249,248,250);var a=Screen.PrimaryScreen.WorkingArea;
  MinimumSize=new Size(422,510);
  using(var g=Graphics.FromHwnd(IntPtr.Zero)){
   var scale=Math.Max(1f,g.DpiX/96f);
   Size=new Size(Math.Min((int)(1170*scale),a.Width-32),Math.Min((int)(850*scale),a.Height-24));
  }
  if(Start.AlicePage)SetUpAlicePage();
  ui.Dock=DockStyle.Fill;ui.DefaultBackgroundColor=BackColor;
  ui.AllowExternalDrop=true;Controls.Add(ui);
  Shown+=async(s,e)=>await Initialize();
  FormClosing+=(s,e)=>{closing=true;mode="";if(school!=null&&!school.IsDisposed)school.Close();};
#if ACCEPTANCE
  ShowInTaskbar=false;Opacity=0;
#endif
 }
 public void ShowFront(){if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;Show();Activate();}
 async Task Initialize(){
  try{
   var opts=new CoreWebView2EnvironmentOptions("--disable-background-networking --disable-component-update --no-first-run --disable-sync --disable-features=msEdgeShoppingAssistant,msEdgeSidebarV2",null,null,false);
   env=await CoreWebView2Environment.CreateAsync(null,Start.Profile,opts);
   await ui.EnsureCoreWebView2Async(env);
   var c=ui.CoreWebView2;
   c.Settings.AreHostObjectsAllowed=false;c.Settings.AreDevToolsEnabled=false;c.Settings.IsWebMessageEnabled=true;
   c.Settings.AreDefaultContextMenusEnabled=false;c.Settings.IsStatusBarEnabled=false;
   c.Settings.IsGeneralAutofillEnabled=false;c.Settings.IsPasswordAutosaveEnabled=false;
   c.NewWindowRequested+=(s,e)=>e.Handled=true;
   bool firstDocument=true;
   c.NavigationStarting+=(s,e)=>{
#if ACCEPTANCE
    File.AppendAllText(@"work\qa\nav-log.txt","start "+e.Uri.Substring(0,Math.Min(38,e.Uri.Length))+"\n");
#endif
    if(firstDocument&&(e.Uri=="about:blank"||e.Uri.StartsWith("data:text/html",StringComparison.OrdinalIgnoreCase))){firstDocument=false;return;}
    e.Cancel=true;
   };
#if ACCEPTANCE
   c.NavigationCompleted+=(s,e)=>File.AppendAllText(@"work\qa\nav-log.txt","end "+e.IsSuccess+" "+e.WebErrorStatus+" "+c.Source.Substring(0,Math.Min(45,c.Source.Length))+"\n");
#endif
   c.DownloadStarting+=(s,e)=>e.Cancel=true;
   c.WebMessageReceived+=Dispatch;
   c.NavigateToString(Start.Resource("page.html"));
#if ACCEPTANCE
   await Acceptance();
#endif
  }catch(Exception ex){
   ExitCode=1;
#if ACCEPTANCE
   File.WriteAllText(@"work\qa\accept-fatal.txt",ex.ToString());
#else
   MessageBox.Show("无法打开本地界面。请确认 Edge WebView2 运行时可用。\r\n"+ex.GetBaseException().Message,"课序",MessageBoxButtons.OK,MessageBoxIcon.Error);
#endif
   Close();
  }
 }
 void Post(object obj){
  if(!closing&&!IsDisposed&&ui.CoreWebView2!=null)ui.CoreWebView2.PostWebMessageAsJson(json.Serialize(obj));
 }
 public void Connection(bool connected){Post(new{signal="connection",connected=connected});}
 public void Stop(){mode="";if(school!=null&&school.Ready)school.SetInfo("已停止执行，已提交的操作请核对 SIS");Post(new{signal="stop"});}
 async Task EnsureSchool(){
  if(school!=null&&school.Ready)return;
  if(opening)throw new InvalidOperationException("学校窗口正在启动，请稍候。");
  opening=true;
  try{
   var s=new School(this);school=s;
   s.FormClosed+=(sender,evt)=>{if(school==s)school=null;Connection(false);};
   s.Show();await s.Init(env);
  }finally{opening=false;}
 }
 async void Dispatch(object sender,CoreWebView2WebMessageReceivedEventArgs e){
  string id="";
  try{
   if(closing||e.Source!="about:blank"||ui.CoreWebView2.Source!="about:blank")return;
   var request=json.Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);
   id=Str(request,"id");if(id.Length>32||id=="")return;
   object result=await HandleRequest(Str(request,"op"),request);
   Post(new{id=id,result=result});
  }catch(Exception ex){
   var msg=ex is InvalidDataException||ex is InvalidOperationException?ex.Message:
    ex is IOException?"文件无法读取或保存，请检查文件是否被占用。":"操作未完成，请核对文件格式或学校窗口。";
#if ACCEPTANCE
   File.AppendAllText(@"work\qa\accept-warnings.txt",ex.ToString()+"\n");
#endif
   Post(new{id=id,error=msg});
  }
 }
 async Task<object> HandleRequest(string op,Dictionary<string,object> r){
  if(Start.AlicePage&&op=="pageReady")return AcknowledgePage(r);
  if(Start.AlicePage&&op=="pageMode")return ChangePageMode(Str(r,"action"));
  if(op=="registry")return await RegistryPlans.Fetch(Str(r,"url"),Bool(r,"refresh"));
  if(op=="openRegistry"){
   var official=RegistryPlans.Check(Str(r,"url"));
   System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(official.AbsoluteUri){UseShellExecute=true});
   return true;
  }
  if(op=="pdfReader")return new{main=Start.Resource("pdf.min.mjs"),worker=Start.Resource("pdf.worker.min.mjs")};
  if(op=="timeCache")return RegistryPlans.Timetable(Str(r,"term"),Str(r,"code"),Str(r,"text"),Bool(r,"write"));
  if(op=="lateFocus"&&!Armed){ShowFront();return true;}
  if(op=="planFocus"&&IsPlanning){ShowFront();return true;}
  if(op=="writerStatus")return new{older=!Start.CanWrite()};
  if(op=="ready"){
   if(Start.AlicePage)return new{ready=true,page=PageCommand(),older=!Start.CanWrite()};
   var path=Start.Initial;
   if(!initialRead&&!String.IsNullOrWhiteSpace(path)){
    initialRead=true;
    if(path.StartsWith(@"\\")||!Path.IsPathRooted(path)||!File.Exists(path))throw new InvalidDataException("请拖入本地文件。");
    var fi=new FileInfo(path);Import.Kind(path);
    if(fi.Length>Import.MaxBytes)throw new InvalidDataException("单个文件不超过 16 MB。");
    return new {name=fi.Name,data=await Import.FileAsync(fi.Name,File.ReadAllBytes(fi.FullName)),checkCart=Start.CheckCart,late=Start.LateStart};
   }
   return new{ready=true,quick=Start.QuickStart,late=Start.LateStart,older=!Start.CanWrite()};
  }
  if(op=="import"){
   if(Armed)throw new InvalidOperationException("执行中无法替换课表。");
   var data=Str(r,"data");if(data.Length>22500000)throw new InvalidDataException("单个文件不超过 16 MB。");
   return await Import.FileAsync(Str(r,"name"),Convert.FromBase64String(data));
  }
  if(op=="save"){
   string tag=Str(r,"tag"),text=Str(r,"content");
   string suffix=tag=="template"?".xlsx":tag=="result"?".csv":".json";
   if(text.Length>900000)throw new InvalidDataException("文件太大。");
   using(var dlg=new SaveFileDialog()){
    dlg.Filter=suffix.Substring(1).ToUpperInvariant()+" 文件|*"+suffix;dlg.DefaultExt=suffix.Substring(1);
    dlg.FileName=(tag=="template"?"预选课表":tag=="result"?"SIS处理结果_"+DateTime.Now.ToString("MMdd-HHmm"):tag=="late"?"课序-补选进度":"我的选课计划")+suffix;
    dlg.InitialDirectory=HomeFolder();dlg.RestoreDirectory=true;dlg.AddExtension=true;dlg.OverwritePrompt=true;
    if(dlg.ShowDialog(this)!=DialogResult.OK)return new{saved=false};
    if(!String.Equals(Path.GetExtension(dlg.FileName),suffix,StringComparison.OrdinalIgnoreCase))throw new InvalidDataException("请保留文件扩展名 "+suffix+"。");
    if(tag=="template")File.WriteAllBytes(dlg.FileName,Start.Bytes("plan.xlsx"));else File.WriteAllText(dlg.FileName,text,new UTF8Encoding(tag=="result"));
    return new{saved=true};
   }
  }
  if(op=="source"){
   string target=Str(r,"name")=="add"?"https://registry.cuhk.edu.cn/faq/162/search":Str(r,"name")=="guide"?"https://registry.cuhk.edu.cn/page/24":"https://registry.cuhk.edu.cn/faq/191/search";
   System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(target){UseShellExecute=true});return true;
  }
  if(op=="license")return new{license=Start.Resource("license")+Environment.NewLine+Start.Resource("notice")+Environment.NewLine+"PDF.js 5.6.205 · Mozilla Foundation"+Environment.NewLine+Start.Resource("pdfjs.license")};
  if(op=="arm"){
   if(Armed)throw new InvalidOperationException("已有任务在执行。");
   var next=Str(r,"mode");
   if(!new[]{"inspect","catalog","planner","roster","cart","validate","prepare","register"}.Contains(next))throw new InvalidDataException("请检查操作模式。");
   if(next!="inspect"&&next!="catalog"&&next!="planner"&&next!="roster"&&!Start.CanWrite())throw new InvalidOperationException("旧版课序仍在运行。请关闭旧版后再开始，课表已保留。");
   if((next=="prepare"||next=="register")&&!Bool(r,"consent"))throw new InvalidOperationException("本次没有启用注册。");
   mode=next;stage="正在核对本次课表";return true;
  }
  if(op=="disarm"){
   mode="";stage=Str(r,"stage");
   if(school!=null&&school.Ready)school.SetInfo(stage);
   if(Bool(r,"returnToPlan"))ShowFront();
   return true;
  }
  if(op=="stage"){stage=Str(r,"text");if(school!=null&&school.Ready)school.SetInfo(stage);return true;}
  if(op=="clearSession"){
   if(Armed)throw new InvalidOperationException("执行中请先停止。");
   if(!Start.CanWrite())throw new InvalidOperationException("旧版课序仍在运行，请关闭旧版后再清除。");
   if(school!=null&&!school.IsDisposed)school.Close();
   await ui.CoreWebView2.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.Cookies|CoreWebView2BrowsingDataKinds.AllDomStorage|CoreWebView2BrowsingDataKinds.DiskCache);
   Connection(false);return true;
  }
  if(op=="listOpen"){
   if(!IsRoster)throw new InvalidOperationException("请先启动课表读取。");
   bool existing=school!=null&&school.Ready;
   await EnsureSchool();
   if(!IsRoster||school==null||!school.Ready)return new{type="closed"};
   school.ShowFront();school.SetInfo(stage);school.ReadList(existing,Bool(r,"current"));
   return true;
  }
  if(op=="view"||op=="open"){
   if(op=="open"&&!Armed)throw new InvalidOperationException("执行已取消。");
   bool existing=school!=null&&school.Ready;
   await EnsureSchool();
   if(school==null||!school.Ready)return new{type="closed"};
   school.ShowFront();school.SetInfo(Armed?stage:school.OnSis?"SIS 已连接，可返回助手继续":"请在学校页面登录，登录后可返回助手");
   if(!existing)school.Navigate(true);
   else if(op=="open"&&Armed)await school.ResumeOrNavigate();
   return true;
  }
  if(school==null||!school.Ready)return new{type="closed"};
  if(op=="focus"){school.ShowFront();return true;}
  if(!Armed)return new{error="当前没有执行中的任务。"};
  if(op=="listScan"||op=="listAct"){
   if(!IsRoster)return new{error="当前没有课表读取任务。"};
   return await school.Query(op,r);
  }
  if(IsRoster)return new{error="读取正式课表期间不允许购物车操作。"};
  if(op=="navigate"){school.Navigate(false);return true;}
  if(op=="scan"||op=="act")return await school.Query(op,r);
  throw new InvalidDataException("未知操作。");
 }
 static string HomeFolder(){return Start.Home.StartsWith("D:",StringComparison.OrdinalIgnoreCase)?Start.Home:Start.Work;}
}
}
