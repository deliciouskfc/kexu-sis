using System;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace KeXu {
// Public Registry only. No SIS profile, cookies, user identifiers or credentials.
internal static class RegistryPlans {
 internal const string Host="registry.cuhk.edu.cn";
 internal static Uri Check(string target) {
  Uri u;
  if(!Uri.TryCreate(target,UriKind.Absolute,out u)||u.Host!=Host||u.Scheme!="https"||u.Port!=443||
     !String.IsNullOrEmpty(u.UserInfo)||u.Query!=""||u.Fragment!=""||
     !(Regex.IsMatch(u.AbsolutePath,@"^/page/[0-9]{1,5}$")||
       Regex.IsMatch(u.AbsolutePath,@"^/sites/default/files/[0-9]{4}-[0-9]{2}/[^/\\]{1,900}\.pdf$",RegexOptions.IgnoreCase))||
     Regex.IsMatch(u.AbsolutePath,@"%(?:2f|5c|00|25)",RegexOptions.IgnoreCase))
    throw new InvalidDataException("只支持教务处的公开课程页面和修读计划。");
  return u;
 }
 static string FileKey(string url){
  using(var h=SHA256.Create())return BitConverter.ToString(h.ComputeHash(Encoding.UTF8.GetBytes(url))).Replace("-","");
 }
 internal static string Folder {get{return Path.Combine(Start.Work,"planner");}}
 static void Atomic(string path,byte[] bytes){
  Directory.CreateDirectory(Path.GetDirectoryName(path));
  var temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
  try{
   File.WriteAllBytes(temp,bytes);
   if(File.Exists(path))File.Replace(temp,path,null);else File.Move(temp,path);
  }finally{if(File.Exists(temp))File.Delete(temp);}
 }
 static bool Valid(byte[] data,bool pdf){
  if(data==null||data.Length<200||data.Length>(pdf?10000000:1400000))return false;
  if(pdf)return Encoding.ASCII.GetString(data,0,5)=="%PDF-";
  var page=Encoding.UTF8.GetString(data);
  return page.Contains("教务处")&&(page.Contains("主修课程规定")||page.Contains("list-icon-2")||page.Contains("文件下载"));
 }
 static async Task<byte[]> Download(Uri u,bool pdf,bool systemProxy) {
  var req=(HttpWebRequest)WebRequest.Create(u);
  req.AllowAutoRedirect=false;req.PreAuthenticate=false;req.UseDefaultCredentials=false;
  if(!systemProxy)req.Proxy=null;
  req.UserAgent="KeXu-SIS/1.3 (CUHK-Shenzhen study plan reader)";
  req.AutomaticDecompression=DecompressionMethods.GZip|DecompressionMethods.Deflate;
  req.Timeout=10000;req.ReadWriteTimeout=10000;
  int limit=pdf?10000000:1400000;
  using(var timer=new System.Threading.Timer(_=>{try{req.Abort();}catch{}},null,12000,System.Threading.Timeout.Infinite))
  using(var res=(HttpWebResponse)await req.GetResponseAsync().ConfigureAwait(false)){
   if(res.StatusCode!=HttpStatusCode.OK||res.ContentLength>limit)throw new InvalidDataException("教务处文件不可用。");
   using(var s=res.GetResponseStream())
   using(var buffer=new MemoryStream()){
    var chunk=new byte[32768];int read;
    while((read=await s.ReadAsync(chunk,0,chunk.Length).ConfigureAwait(false))>0){
     if(buffer.Length+read>limit)throw new InvalidDataException("教务处文件过大。");
     buffer.Write(chunk,0,read);
    }
    var data=buffer.ToArray();
    if(!Valid(data,pdf))throw new InvalidDataException("教务处页面格式不符，请检查校园网。");
    return data;
   }
  }
 }
 internal static async Task<object> Fetch(string url,bool refresh){
  var u=Check(url);bool pdf=u.AbsolutePath.EndsWith(".pdf",StringComparison.OrdinalIgnoreCase);
  string path=Path.Combine(Folder,"official",FileKey(u.AbsoluteUri)+(pdf?".pdf":".html"));
  var old=File.Exists(path)?File.GetLastWriteTimeUtc(path):DateTime.MinValue;
  byte[] local=null;
  if(old>DateTime.MinValue&&new FileInfo(path).Length<=10000000){
   try{local=File.ReadAllBytes(path);}catch(IOException){}
  }
  bool has=Valid(local,pdf);bool stale=false,cached=has;
  if(refresh||!has||(DateTime.UtcNow-old).TotalHours>(pdf?24:6)){
   byte[] bytes=null;
   for(int attempt=0;attempt<2&&bytes==null;attempt++){
    try{bytes=await Download(u,pdf,attempt==1).ConfigureAwait(false);}
    catch(WebException){}catch(IOException){}catch(InvalidDataException){}
   }
   if(bytes!=null){
    local=bytes;cached=false;old=DateTime.UtcNow;
    try{Atomic(path,bytes);}catch(IOException){}catch(UnauthorizedAccessException){}
   }else if(!has)throw new InvalidDataException("无法读取教务处的公开修读计划，请检查网络或打开官网。");
   else stale=true;
  }
  return new{url=u.AbsoluteUri,pdf=pdf,cached=cached,stale=stale,at=old.ToLocalTime().ToString("yyyy-MM-dd HH:mm"),
    data=pdf?Convert.ToBase64String(local):Encoding.UTF8.GetString(local)};
 }
 internal static object Timetable(string term,string code,string text,bool write){
  if(!Regex.IsMatch(term,@"^\d{2}(10|20|50)$")||!Regex.IsMatch(code,@"^[A-Z]{2,6}\d{3,5}[A-Z]{0,2}$"))
   throw new InvalidDataException("学期或课程代码有误。");
  var file=Path.Combine(Folder,"times",term+"-"+code+".json");
  if(write){
   if(text.Length>850000||text.Length<3)throw new InvalidDataException("课时记录大小异常。");
   Atomic(file,new UTF8Encoding(false).GetBytes(text));return true;
  }
  if(!File.Exists(file)||new FileInfo(file).Length>1700000)return null;
  return File.ReadAllText(file,Encoding.UTF8);
 }
}
}
