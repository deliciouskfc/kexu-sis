using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Drawing;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
namespace KeXu {
internal sealed partial class School : Form {
 const string Login="https://sis.cuhk.edu.cn/sso/login_en.html";
 const string Cart="https://sis.cuhk.edu.cn/psp/csprd/EMPLOYEE/HRMS/c/SA_LEARNER_SERVICES_2.SSR_SSENRL_CART.GBL?Page=SSR_SSENRL_CART&Action=A";
 const string Sis="sis.cuhk.edu.cn";
 const string Schedule="https://sis.cuhk.edu.cn/psp/csprd/EMPLOYEE/HRMS/c/SA_LEARNER_SERVICES.SSR_SSENRL_LIST.GBL";
 readonly string listReader="("+Start.Resource("list.js")+")";
 readonly WebView2 web=new WebView2();
 readonly Label info=new Label(),site=new Label();
 readonly Button stop=new Button(),again=new Button(),back=new Button();
 readonly MainForm app;
 readonly JavaScriptSerializer json=new JavaScriptSerializer();
 readonly string reader="("+Start.Resource("sis.js")+")";
 bool isLoading,closing,network,blocked,signInPage;
 string networkMessage="";
 int signinAttempts=0;
 ulong navigation;
 public bool Ready { get{return !closing&&!IsDisposed&&web.CoreWebView2!=null;} }
 public bool OnSis { get{Uri u;return Ready&&Uri.TryCreate(web.CoreWebView2.Source,UriKind.Absolute,out u)&&u.Host==Sis&&u.AbsolutePath.IndexOf("/EMPLOYEE/",StringComparison.OrdinalIgnoreCase)>=0&&!network&&!isLoading&&!signInPage;} }
 static bool Allowed(Uri u){
  if(u==null||!u.IsAbsoluteUri||u.Scheme!="https"||u.Port!=443||!String.IsNullOrEmpty(u.UserInfo))return false;
  return u.Host==Sis||u.Host.EndsWith(".cuhk.edu.cn",StringComparison.OrdinalIgnoreCase)||u.Host=="login.microsoftonline.com"||u.Host=="login.live.com";
 }
 public School(MainForm app){
  this.app=app;Text="SIS  ·  香港中文大学（深圳）";Icon=app.Icon;
  AutoScaleMode=AutoScaleMode.Dpi;AutoScaleDimensions=new SizeF(96,96);
  Font=new Font("Microsoft YaHei UI",9);
  StartPosition=FormStartPosition.CenterScreen;MinimumSize=new Size(620,470);
  var a=Screen.FromControl(app).WorkingArea;
  using(var g=Graphics.FromHwnd(IntPtr.Zero)){
   var scale=Math.Max(1f,g.DpiX/96f);
   Size=new Size(Math.Min(a.Width-22,(int)(1220*scale)),Math.Min(a.Height-22,(int)(850*scale)));
  }
  BackColor=Color.White;
  var bar=new TableLayoutPanel{Dock=DockStyle.Top,Height=68,ColumnCount=4,RowCount=1,Padding=new Padding(16,5,13,5),BackColor=Color.FromArgb(246,245,251)};
  bar.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
  for(int i=0;i<3;i++)bar.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,i==0?112:94));
  var lines=new TableLayoutPanel{Dock=DockStyle.Fill,RowCount=2,ColumnCount=1,Margin=Padding.Empty};
  lines.RowStyles.Add(new RowStyle(SizeType.Percent,55));lines.RowStyles.Add(new RowStyle(SizeType.Percent,45));
  info.Dock=site.Dock=DockStyle.Fill;info.TextAlign=site.TextAlign=ContentAlignment.MiddleLeft;
  info.ForeColor=Color.FromArgb(60,38,101);info.Font=new Font(Font,FontStyle.Bold);
  site.ForeColor=Color.FromArgb(89,87,100);info.AutoEllipsis=site.AutoEllipsis=true;
  lines.Controls.Add(info,0,0);lines.Controls.Add(site,0,1);bar.Controls.Add(lines,0,0);
  back.Text="返回助手";again.Text="购物车";stop.Text="停止执行";
  int col=1;foreach(var button in new[]{back,again,stop}){
   button.FlatStyle=FlatStyle.Flat;button.Dock=DockStyle.Fill;button.BackColor=Color.White;
   button.FlatAppearance.BorderColor=Color.FromArgb(216,213,226);button.Cursor=Cursors.Hand;
   button.Margin=new Padding(4,10,3,10);bar.Controls.Add(button,col++,0);
  }
  stop.ForeColor=Color.FromArgb(162,48,52);
  back.Click+=(s,e)=>app.ShowFront();
  stop.Click+=(s,e)=>{app.Stop();app.ShowFront();};
  again.Click+=(s,e)=>{if(!app.Armed&&Ready)Navigate(false);};
  web.Dock=DockStyle.Fill;web.AllowExternalDrop=false;
  Controls.Add(web);Controls.Add(bar);
  FormClosing+=(s,e)=>{closing=true;if(app.Armed)app.Stop();};
  SetInfo("在学校页面完成登录或查看购物车");
#if ACCEPTANCE
  ShowInTaskbar=false;Opacity=0;
#endif
 }
 public void SetInfo(string status){
  info.Text=status;
  stop.Enabled=app.Armed;again.Enabled=!app.Armed;
 }
 public async Task Init(CoreWebView2Environment env){
  await web.EnsureCoreWebView2Async(env);var core=web.CoreWebView2;
  var prefs=core.Settings;
  prefs.AreHostObjectsAllowed=false;prefs.IsWebMessageEnabled=false;
  prefs.IsPasswordAutosaveEnabled=false;prefs.IsGeneralAutofillEnabled=false;
  prefs.AreDevToolsEnabled=false;prefs.IsStatusBarEnabled=true;
  core.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
  core.DownloadStarting+=(s,e)=>{e.Cancel=true;};
  core.NavigationStarting+=(s,e)=>{
   Uri u;
   if(!Uri.TryCreate(e.Uri,UriKind.Absolute,out u)||!Allowed(u)){e.Cancel=true;blocked=true;isLoading=false;site.Text="已停止跳转到未知站点";return;}
   navigation=e.NavigationId;network=false;isLoading=true;blocked=false;
   site.Text="正在连接    "+u.Host;
  };
  core.NavigationCompleted+=async(s,e)=>{
   if(closing||e.NavigationId!=navigation)return;
   isLoading=false;
   Uri current;if(!Uri.TryCreate(core.Source,UriKind.Absolute,out current))return;
   if(!e.IsSuccess&&e.WebErrorStatus!=CoreWebView2WebErrorStatus.OperationCanceled){
    network=true;
    networkMessage="学校页面加载失败（"+e.WebErrorStatus+"）。请检查校园网、VPN 或系统代理。";
    site.Text=networkMessage;return;
   }
   site.Text="HTTPS    "+current.Host;
   if(!Allowed(current))return;
   signInPage=false;
   if(current.Host==Sis){
    isLoading=true;
    string choice="";
    try{choice=await core.ExecuteScriptAsync("!!document.querySelector('a.link_btn[href=\"https://sis.cuhk.edu.cn/sso/login_en.html\"]')");}catch{}
    if(closing||e.NavigationId!=navigation)return;
    isLoading=false;
    signInPage=choice=="true"||current.Query.IndexOf("cmd=login",StringComparison.OrdinalIgnoreCase)>=0;
   }
   if(signInPage&&signinAttempts<1){
    signinAttempts++;isLoading=true;
    BeginInvoke((MethodInvoker)(()=>{if(Ready)core.Navigate(Login);}));
   }
   app.Connection(OnSis);
  };
  core.NewWindowRequested+=(s,e)=>{
   e.Handled=true;Uri u;
   if(Uri.TryCreate(e.Uri,UriKind.Absolute,out u)&&Allowed(u)&&!app.Armed)core.Navigate(u.AbsoluteUri);
  };
  core.ProcessFailed+=(s,e)=>{network=true;networkMessage="SIS 浏览器进程已退出。请关闭学校窗口后再试。";};
#if ACCEPTANCE
  await InstallFixtures(core);
#endif
 }
 public void ShowFront(){if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;Show();Activate();}
 public void Navigate(bool start){
  if(!Ready)return;
  if(start)signinAttempts=0;
  isLoading=true;network=false;
  web.CoreWebView2.Navigate(Cart);
 }
 public void ReadList(bool existing,bool current){
  if(!Ready||!app.IsRoster)return;
  Uri u;
  if(existing&&!network&&!blocked&&Uri.TryCreate(web.CoreWebView2.Source,UriKind.Absolute,out u)&&Allowed(u)){
   if(signInPage||u.Host!=Sis||u.AbsolutePath.StartsWith("/sso/",StringComparison.OrdinalIgnoreCase)||u.Query.IndexOf("cmd=login",StringComparison.OrdinalIgnoreCase)>=0)return;
   if(current&&(u.AbsolutePath.IndexOf("SSR_SSENRL_LIST.GBL",StringComparison.OrdinalIgnoreCase)>=0||
     u.AbsolutePath.IndexOf("/EMPLOYEE/HRMS/h/",StringComparison.OrdinalIgnoreCase)>=0))return;
  }
  signinAttempts=0;isLoading=true;network=false;blocked=false;
  web.CoreWebView2.Navigate(Schedule);
 }
 public async Task ResumeOrNavigate(){
  if(!Ready||isLoading)return;
  if(blocked||network){Navigate(true);return;}
  // Leave an in-progress sign-in, CAPTCHA or term choice alone. A fresh cart URL
  // would throw away a user's navigation and can start the wizard over.
  ulong before=navigation;
  object state=await Query("scan",new Dictionary<string,object>());
  if(!Ready||!app.Armed||isLoading||before!=navigation)return;
  var page=state as Dictionary<string,object>;
  if(page==null)return; // login/home/busy from the native checks are handled by the runner
  string type=MainForm.Str(page,"type");
  if(type=="cart"||type=="term"||type=="search"||type=="results"||type=="login"||
     type=="challenge"||type=="busy"||type=="dialog"||type=="expired")return;
  Navigate(true);
 }
 public async Task<object> Query(string op,Dictionary<string,object> request){
  if(!Ready)return new{type="closed"};
  if(blocked)return new{type="blocked"};
  if(network)return new{type="network",message=networkMessage};
  bool roster=op=="listScan"||op=="listAct";
  if(roster!=app.IsRoster)return new{error="stale"};
  if(isLoading)return (op=="scan"||op=="listScan")?(object)new{type="busy"}:new{error="stale"};
  Uri u;
  if(!Uri.TryCreate(web.CoreWebView2.Source,UriKind.Absolute,out u)||!Allowed(u))return new{type="blocked"};
  if(signInPage||u.Host!=Sis||u.AbsolutePath.StartsWith("/sso/",StringComparison.OrdinalIgnoreCase)||u.Query.IndexOf("cmd=login",StringComparison.OrdinalIgnoreCase)>=0){
   if(op=="act"||op=="listAct")return new{error="stale"};
   return new{type="login"};
  }
  bool portal=u.AbsolutePath.StartsWith("/psp/",StringComparison.OrdinalIgnoreCase)&&u.AbsolutePath.IndexOf("/EMPLOYEE/HRMS/h/",StringComparison.OrdinalIgnoreCase)>=0;
  if(!portal&&(u.AbsolutePath.IndexOf("/SA_LEARNER_SERVICES",StringComparison.OrdinalIgnoreCase)<0||u.AbsolutePath.IndexOf(".SSR_SSENRL_",StringComparison.OrdinalIgnoreCase)<0)){
   if(op=="act"||op=="listAct")return new{error="stale"};
   return new{type="home"};
  }
  string key=MainForm.Str(request,"key");
  if(roster){
   if(!portal&&!u.AbsolutePath.EndsWith(".SSR_SSENRL_LIST.GBL",StringComparison.OrdinalIgnoreCase))
    return op=="listAct"?(object)new{error="stale"}:new{type="home"};
   if(op=="listAct"&&!System.Text.RegularExpressions.Regex.IsMatch(key,@"^(?:listGo|listChange|listFilters|listTerm[0-9]{1,2})$"))return new{error="stale"};
   var listCommand=new{op=op,key=key,stamp=MainForm.Str(request,"stamp")};
   if(listCommand.stamp.Length>10000)return new{error="stale"};
   try{
    string valueList=await web.CoreWebView2.ExecuteScriptAsync(listReader+"("+json.Serialize(listCommand)+")");
    if(!app.IsRoster)return new{error="stale"};
    if(!String.IsNullOrEmpty(valueList)&&valueList!="null")return json.DeserializeObject(valueList);
   }catch{}
   return op=="listAct"?(object)new{error="stale"}:new{type="busy"};
  }
  if(op=="act"&&(!app.Armed||!app.KeyAllowed(key)))return new{error="操作已取消或未启用。"};
  object value;request.TryGetValue("value",out value);
  var body=new{op=op,key=key,stamp=MainForm.Str(request,"stamp"),value=value,explicitAction=app.KeyAllowed(key)&&MainForm.Bool(request,"explicit")};
  var command=new Dictionary<string,object>{{"op",op},{"key",key},{"stamp",body.stamp},{"value",value},{"explicit",body.explicitAction}};
  if(app.IsPlanning)command["planning"]=true;
  if(MainForm.Bool(request,"checkTeachers"))command["checkTeachers"]=true;
  string res;
  try{res=await web.CoreWebView2.ExecuteScriptAsync(reader+"("+json.Serialize(command)+")");}
  catch(Exception){if(op=="act")return new{error="页面发生跳转。请核对 SIS 最近一次操作。"};return new{type="busy"};}
  if(String.IsNullOrEmpty(res)||res=="null"){
   if(op=="act")return new{error="SIS 未确认点击结果，请核对当前页面。"};
   return new{type="unknown"};
  }
  return json.DeserializeObject(res);
 }
}
}
