using System;
using System.IO;
using System.Text;
using System.Linq;
using System.Windows.Forms;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Threading;
using System.Security.Cryptography;
[assembly: AssemblyTitle("课序 · 港中深 SIS 选课助手")]
[assembly: AssemblyProduct("课序")]
[assembly: AssemblyDescription("修读计划、快速排课、购物车及加退课周补选")]
[assembly: AssemblyVersion("1.3.0.0")]
[assembly: AssemblyFileVersion("1.3.0.0")]
namespace KeXu {
internal static class Start {
 public static string Home,Work,Runtime,Profile;
 public static string Initial;
 public static bool CheckCart,QuickStart,LateStart,AlicePage;
 static Mutex writer;
 static bool ownsWriter;
 // A new version can display a plan alongside an old instance. Keep the
 // original cross-version mutex for every operation that can change SIS.
 public static bool CanWrite(){
  if(ownsWriter)return true;
  try{ownsWriter=writer.WaitOne(0);}catch(AbandonedMutexException){ownsWriter=true;}
  return ownsWriter;
 }
 public static byte[] Bytes(string name){
  using(var s=Assembly.GetExecutingAssembly().GetManifestResourceStream(name)){
   if(s==null)throw new InvalidDataException("缺少内置资源。");
   using(var b=new MemoryStream()){s.CopyTo(b);return b.ToArray();}
  }
 }
 public static string Resource(string name){return Encoding.UTF8.GetString(Bytes(name)).TrimStart('\ufeff');}
 [DllImport("user32.dll")] private static extern bool SetProcessDpiAwarenessContext(IntPtr value);
 [STAThread] public static int Main(string[] args){
  try{
   try{SetProcessDpiAwarenessContext(new IntPtr(-4));}catch{}
   Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
   var d=new DriveInfo("D");
   if(!d.IsReady||d.AvailableFreeSpace<256L*1024*1024)throw new IOException("D 盘不可用或剩余空间不足 256 MB。请腾出空间后再启动。");
   Home=Path.GetDirectoryName(Application.ExecutablePath);
   var project=Home.IndexOf(@"\outputs",StringComparison.OrdinalIgnoreCase);
   Work=Home.StartsWith(@"D:\Codex\",StringComparison.OrdinalIgnoreCase)&&project>=0 ?
    Path.Combine(Home.Substring(0,project),"work","KeXu") : @"D:\Codex\KeXu\work";
#if ACCEPTANCE
   Work=Path.GetFullPath(@"work\qa\acceptance");
#endif
   Runtime=Path.Combine(Work,"runtime","1.0.3650.58");
   Profile=Path.Combine(Work,"browser");
   string tmp=Path.Combine(Work,"tmp");
   Directory.CreateDirectory(Runtime);Directory.CreateDirectory(tmp);Directory.CreateDirectory(Profile);
   foreach(var k in new[]{"TEMP","TMP","TMPDIR"})Environment.SetEnvironmentVariable(k,tmp);
   Environment.SetEnvironmentVariable("WEBVIEW2_USER_DATA_FOLDER",Profile);
   Environment.SetEnvironmentVariable("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",null);
   Environment.SetEnvironmentVariable("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER",null);
   bool created;
#if ACCEPTANCE
   string mutexName=@"Local\KeXuSIS-QA";
#else
   string mutexName=@"Local\KeXuSIS-1";
#endif
   CheckCart=args.Length==2&&args[0]=="--check-cart";
   AlicePage=args.Length==1&&args[0]=="--alice-page";
   if(AlicePage&&!AliceLink.Connect())return 2;
   QuickStart=args.Length==1&&args[0]=="--planner";
   LateStart=(args.Length==1||args.Length==2)&&args[0]=="--late-add";
   using(var current=new Mutex(true,mutexName+"-1.3.0",out created)){
    if(!created){
     if(AlicePage){AliceLink.ReportBusy();return 3;}
     throw new InvalidOperationException("选课助手已打开。请在已有窗口中拖入课表，避免两次执行。");
    }
    using(writer=new Mutex(true,mutexName,out ownsWriter)){
    if(!CheckCart&&!LateStart&&!CanWrite()){
     if(args.Length==0||QuickStart||AlicePage)QuickStart=true;
     else throw new InvalidOperationException("旧版课序仍在运行。请先保存原课表并关闭旧版，或单独打开新版使用快速排课。");
    }
    var native=Bytes("WebView2Loader.dll");var file=Path.Combine(Runtime,"WebView2Loader.dll");
    if(!File.Exists(file)||new FileInfo(file).Length!=native.Length||!File.ReadAllBytes(file).SequenceEqual(native))File.WriteAllBytes(file,native);
    if(!File.ReadAllBytes(file).SequenceEqual(native))throw new InvalidDataException("微软运行组件校验失败。");
    AppDomain.CurrentDomain.AssemblyResolve+=(sender,e)=>{
     var n=new AssemblyName(e.Name).Name;
     if(n!="Microsoft.Web.WebView2.Core"&&n!="Microsoft.Web.WebView2.WinForms")return null;
     return Assembly.Load(Bytes(n+".dll"));
    };
    Initial=CheckCart||LateStart&&args.Length==2?args[1]:args.Length==1&&!QuickStart&&!LateStart&&!AlicePage?args[0]:null;
    try{return Run();}finally{if(ownsWriter)writer.ReleaseMutex();}
    }
   }
  }catch(Exception ex){
#if ACCEPTANCE
   File.WriteAllText(@"work\qa\accept-fatal.txt",ex.ToString());return 1;
#else
   MessageBox.Show("无法启动选课助手。\r\n"+ex.GetBaseException().Message+"\r\n需要 Windows 10/11 x64 与 Microsoft Edge WebView2。","课序",MessageBoxButtons.OK,MessageBoxIcon.Warning);return 1;
#endif
  }
 }
 [MethodImpl(MethodImplOptions.NoInlining)] static int Run(){
  Microsoft.Web.WebView2.Core.CoreWebView2Environment.SetLoaderDllFolderPath(Runtime);
  using(var main=new MainForm()){Application.Run(main);return main.ExitCode;}
 }
}
}
