// Windows-only, private stdio channel to KeXu's desktop plug-in. No HTTP port.
// Only our own WebView2 window is positioned. Alice's process and WebView
// are not modified. Windows keeps this page above its owner, never topmost.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace KeXu {
internal static class AliceLink {
 internal sealed class Request {
  public int seq;
  public string screen;
  public object state;
 }
 static StreamReader input;
 static StreamWriter output;
 internal static Request Current;
 static readonly JavaScriptSerializer Json=new JavaScriptSerializer{MaxJsonLength=12288,RecursionLimit=12};
 public static bool Connect(){
  if(!Console.IsInputRedirected||!Console.IsOutputRedirected)return false;
  input=new StreamReader(Console.OpenStandardInput(),new UTF8Encoding(false,true));
  output=new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)){AutoFlush=true};
  var pending=Task.Run(()=>Read());
  if(!pending.Wait(6000))return false;
  Current=pending.Result;
  return Current!=null;
 }
 internal static Request Read(){
  try{
   var line=input.ReadLine();
   if(String.IsNullOrEmpty(line)||line.Length>12288)return null;
   var cmd=Json.Deserialize<Dictionary<string,object>>(line);
   object value,state;
   if(cmd==null||!cmd.TryGetValue("v",out value)||!Object.Equals(value,1)||
      !cmd.TryGetValue("seq",out value)||!(value is int)||(int)value<1||
      !cmd.TryGetValue("state",out state)||!(state==null||state is Dictionary<string,object>))return null;
   var screen=MainForm.Str(cmd,"screen");
   if(screen!="home"&&screen!="planner"&&screen!="late")return null;
   return new Request{seq=(int)value,screen=screen,state=state};
  }catch{return null;}
 }
 public static void ReportBusy(){try{output.WriteLine("busy");}catch{}}
 public static void Ready(int seq){try{output.WriteLine("ready "+seq);}catch{}}
}

internal sealed partial class MainForm {
 [StructLayout(LayoutKind.Sequential)] struct ClientBox { public int L,T,R,B; }
 [StructLayout(LayoutKind.Sequential)] struct ScreenPoint { public int X,Y; }
 delegate bool EnumWindow(IntPtr window,IntPtr param);
 [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindow visit,IntPtr data);
 [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window,out ClientBox rc);
 [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr window,ref ScreenPoint point);
 [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
 [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out int pid);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr window,StringBuilder text,int capacity);
 [DllImport("user32.dll",EntryPoint="SetWindowLongPtrW",SetLastError=true)] static extern IntPtr SetOwnWindowOwner(IntPtr window,int index,IntPtr owner);
 [DllImport("user32.dll",EntryPoint="GetWindowLongPtrW")] static extern IntPtr ReadWindowOwner(IntPtr window,int index);
 const int OwnerIndex=-8;
 readonly Timer pageTrack=new Timer{Interval=65};
 IntPtr aliceWindow=IntPtr.Zero;
 int alicePid;
 bool docked,pageHidden,readerStarted,ended,changingPage;
 Rectangle freeBounds;
 bool HasAlice(){
  int pid;
  return aliceWindow!=IntPtr.Zero&&GetWindowThreadProcessId(aliceWindow,out pid)!=0&&pid==alicePid;
 }
 bool FindAlice(){
  if(HasAlice())return true;
  aliceWindow=IntPtr.Zero;
  var candidates=new HashSet<int>();
  using(var self=Process.GetCurrentProcess()){
   foreach(var process in Process.GetProcessesByName("thzh-alice-desktop")){
    using(process){try{if(process.SessionId==self.SessionId)candidates.Add(process.Id);}catch{}}
   }
  }
  if(candidates.Count!=1)return false;
  EnumWindows((hwnd,ignore)=>{
   int id;
   if(GetWindowThreadProcessId(hwnd,out id)==0||!candidates.Contains(id)||!IsWindowVisible(hwnd))return true;
   var title=new StringBuilder(180);
   GetWindowText(hwnd,title,title.Capacity);
   string s=title.ToString();
   if(!s.StartsWith("THZH",StringComparison.OrdinalIgnoreCase)||
      (!s.Contains("爱丽丝")&&s.IndexOf("Alice",StringComparison.OrdinalIgnoreCase)<0))return true;
   ClientBox rc;
   if(!GetClientRect(hwnd,out rc)||rc.R<300||rc.B<230)return true;
   aliceWindow=hwnd;alicePid=id;return false;
  },IntPtr.Zero);
  return HasAlice();
 }
 bool TryArea(out Rectangle area){
  area=Rectangle.Empty;
  if(!HasAlice()||!IsWindowVisible(aliceWindow)||IsIconic(aliceWindow))return false;
  ClientBox c;var p=new ScreenPoint();
  if(!GetClientRect(aliceWindow,out c)||!ClientToScreen(aliceWindow,ref p))return false;
  if(c.R-c.L<320||c.B-c.T<240)return false;
  area=new Rectangle(p.X,p.Y,c.R-c.L,c.B-c.T);
  return true;
 }
 void SetUpAlicePage(){
#if ACCEPTANCE
  CreateTestOwner();
#endif
  Text="课序 · Alice 工作台";
  freeBounds=Bounds;
  Rectangle area;
  if(FindAlice()&&TryArea(out area)){
   StartPosition=FormStartPosition.Manual;
   docked=true;
   MinimumSize=Size.Empty;
   ShowInTaskbar=false;
   FormBorderStyle=FormBorderStyle.None;
   Bounds=area;
  }
  Shown+=(s,e)=>{
   if(docked){
    if(HasAlice())SetOwnWindowOwner(Handle,OwnerIndex,aliceWindow);
    if(!HasAlice()||ReadWindowOwner(Handle,OwnerIndex)!=aliceWindow)FloatPage();
   }
   FollowAlice();
   pageTrack.Start();
  };
  FormClosed+=(s,e)=>{pageTrack.Stop();pageTrack.Dispose();};
  pageTrack.Tick+=(s,e)=>FollowAlice();
 }
 void FollowAlice(){
  if(changingPage||closing||ended||IsDisposed||!docked||pageHidden)return;
  if(!HasAlice()){FloatPage();return;}
  Rectangle area;
  if(!TryArea(out area)){
   if(!IsWindowVisible(aliceWindow)&&Visible&&!Armed){
    Post(new{signal="pageSuspend"});
    Hide();pageHidden=true;
   }
   return;
  }
  if(Bounds!=area)Bounds=area;
 }
 void FloatPage(){
  if(!docked||changingPage)return;
  changingPage=true;
  try{
   docked=false;
   if(IsHandleCreated)SetOwnWindowOwner(Handle,OwnerIndex,IntPtr.Zero);
   FormBorderStyle=FormBorderStyle.Sizable;
   ShowInTaskbar=true;
   MinimumSize=new Size(422,510);
   var a=Screen.FromControl(this).WorkingArea;
   var w=Math.Min(freeBounds.Width,a.Width-28);
   var h=Math.Min(freeBounds.Height,a.Height-24);
   Bounds=new Rectangle(a.X+(a.Width-w)/2,a.Y+(a.Height-h)/2,w,h);
   if(!pageHidden){Show();Activate();}
  }finally{changingPage=false;}
  Post(new{signal="pageMode",docked=false,available=!ended});
 }
 bool DockPage(){
  Rectangle area;
  if(ended||!FindAlice()||!TryArea(out area))return false;
  if(docked)return true;
  changingPage=true;
  try{
   if(WindowState!=FormWindowState.Normal)WindowState=FormWindowState.Normal;
   freeBounds=Bounds;
   docked=true;
   MinimumSize=Size.Empty;
   ShowInTaskbar=false;
   FormBorderStyle=FormBorderStyle.None;
   SetOwnWindowOwner(Handle,OwnerIndex,aliceWindow);
   Bounds=area;
  }finally{changingPage=false;}
  if(ReadWindowOwner(Handle,OwnerIndex)!=aliceWindow){FloatPage();return false;}
  return true;
 }
 object PageCommand(){
  var cmd=AliceLink.Current;
  return new {cmd.seq,cmd.screen,cmd.state,docked,available=!ended};
 }
 object ChangePageMode(string action){
  if(ended||closing)throw new InvalidOperationException("Alice 已关闭。当前工作台仍可继续使用。");
  if(Armed||opening)throw new InvalidOperationException("请等任务完成或先停止任务。");
  if(action=="back"){
   if(!FindAlice()||!IsWindowVisible(aliceWindow)||IsIconic(aliceWindow))
    throw new InvalidOperationException("请先打开 Alice 主窗口。");
   // Hide the live page without destroying its WebView or its unsaved plan.
   pageHidden=true;
   Hide();
  }else if(action=="float"){
   FloatPage();
  }else if(action=="dock"){
   if(!DockPage())throw new InvalidOperationException("请先恢复 Alice 主窗口，再点「贴回 Alice」。");
  }else throw new InvalidDataException("无法识别的页面操作。");
  return new {docked,available=!ended};
 }
 object AcknowledgePage(Dictionary<string,object> args){
  object seq;
  if(!args.TryGetValue("seq",out seq)||!Object.Equals(seq,AliceLink.Current.seq))return false;
  AliceLink.Ready((int)seq);
  if(!readerStarted){readerStarted=true;ReceivePages();}
  return true;
 }
 async void ReceivePages(){
  try{
   while(!closing&&!IsDisposed){
    var cmd=await Task.Run(()=>AliceLink.Read());
    if(closing||IsDisposed)return;
    if(cmd==null)break;
    if(cmd.seq<=AliceLink.Current.seq)continue;
    AliceLink.Current=cmd;
    if(!Armed&&!opening){
     if(pageHidden||docked){
      if(!DockPage()&&docked)FloatPage();
     }
     pageHidden=false;
     ShowFront();
     FollowAlice();
    }
    Post(new {signal="pageOpen",page=PageCommand()});
   }
  }catch(ObjectDisposedException){}catch(InvalidOperationException){}
  if(closing||IsDisposed)return;
  // On reload preserve an open plan as an independent window. In particular
  // a background page must not keep the single-writer lock forever.
  ended=true;
  pageTrack.Stop();
  if(pageHidden&&!Armed){Close();return;}
  FloatPage();
  Post(new{signal="pageMode",docked=false,available=false});
 }
}
}
