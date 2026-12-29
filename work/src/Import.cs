using System;
using System.IO;
using System.IO.Compression;
using System.Xml;
using System.Xml.Linq;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Windows.Foundation;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Data.Pdf;
using Windows.Storage.Streams;

namespace KeXu {
internal static class Import {
 public const int MaxBytes = 16*1024*1024;
 public static readonly string[] Types = {".xlsx",".csv",".tsv",".txt",".ics",".json",".png",".jpg",".jpeg",".bmp",".pdf"};
 public static string Kind(string name){
  var ext=Path.GetExtension(name).ToLowerInvariant();
  if(!Types.Contains(ext))throw new InvalidDataException("请选择 XLSX、CSV、文本、JSON、ICS、截图或 PDF。旧版 XLS 请先另存为 XLSX。");
  return ext.TrimStart('.');
 }
 public static async Task<object> FileAsync(string name,byte[] bytes){
  string kind=Kind(name);
  if(bytes==null||bytes.Length==0||bytes.Length>MaxBytes)throw new InvalidDataException("文件不能为空，单个文件不超过 16 MB。");
  if(kind=="xlsx")return await Task.Run<object>(()=>Excel(bytes));
  if(new[]{"jpg","jpeg","png","bmp","pdf"}.Contains(kind)){
   try{return await Task.Run<object>(async ()=>new {kind="ocr",text=await Ocr(bytes,kind=="pdf")});}
   catch(InvalidDataException){throw;}
   catch(Exception){throw new InvalidDataException("本机无法识别这份图片或 PDF。请改用清晰的截图、Excel 或粘贴文字。");}
  }
  string content;
  if(bytes[0]==0xff&&bytes.Length>1&&bytes[1]==0xfe)content=Encoding.Unicode.GetString(bytes,2,bytes.Length-2);
  else if(bytes[0]==0xfe&&bytes.Length>1&&bytes[1]==0xff)content=Encoding.BigEndianUnicode.GetString(bytes,2,bytes.Length-2);
  else {
   try{content=new UTF8Encoding(false,true).GetString(bytes);}
   catch(DecoderFallbackException){content=Encoding.GetEncoding("GB18030").GetString(bytes);}
  }
  if(content.Length>750000||content.Contains("\0"))throw new InvalidDataException("文件过大或不是可读文本，请只保留要选的课程。");
  return new {kind=kind,text=content.TrimStart('\ufeff')};
 }
 static XDocument Xml(ZipArchive z,string path,bool optional=false){
  var entry=z.GetEntry(path);
  if(entry==null){if(optional)return null;throw new InvalidDataException("工作簿不完整，请另存为 XLSX 后再试。");}
  if(entry.Length>16*1024*1024)throw new InvalidDataException("工作表过大，请只保留预选课程。");
  var cfg=new XmlReaderSettings { DtdProcessing=DtdProcessing.Prohibit,XmlResolver=null,MaxCharactersInDocument=16*1024*1024,IgnoreComments=true };
  using(var s=entry.Open())using(var xr=XmlReader.Create(s,cfg))return XDocument.Load(xr);
 }
 static IEnumerable<XElement> Tags(XContainer node,string local){return node.Descendants().Where(x=>x.Name.LocalName==local);}
 static string Rich(XElement item){return String.Concat(Tags(item,"t").Where(x=>x.Parent.Name.LocalName!="rPh").Select(x=>x.Value));}
 static int Column(string reference,int fallback){
  int col=0;
  foreach(char c in (reference??"").ToUpperInvariant()){
   if(c<'A'||c>'Z')break;
   col=col*26+(int)(c-'A')+1;if(col>16384)return 16385;
  }
  return col==0?fallback:col-1;
 }
 static object Excel(byte[] raw){
  using(var z=new ZipArchive(new MemoryStream(raw,false),ZipArchiveMode.Read)){
   if(z.Entries.Count>1200||z.Entries.Sum(e=>e.Length)>64*1024*1024)throw new InvalidDataException("工作簿展开后过大，请仅保留要导入的课表。");
   var workbook=Xml(z,"xl/workbook.xml");
   var rel=Xml(z,"xl/_rels/workbook.xml.rels");
   var strings=Xml(z,"xl/sharedStrings.xml",true);
   var ss=strings==null?new string[0]:Tags(strings,"si").Select(Rich).ToArray();
   var sheets=new List<object>(); int characters=0;
   foreach(var sheet in Tags(workbook,"sheet")){
    string state=(string)sheet.Attribute("state");
    if(state=="hidden"||state=="veryHidden")continue;
    var id=sheet.Attributes().FirstOrDefault(a=>a.Name.LocalName=="id");
    if(id==null)continue;
    var link=Tags(rel,"Relationship").FirstOrDefault(x=>(string)x.Attribute("Id")==id.Value);
    if(link==null||(string)link.Attribute("TargetMode")=="External")continue;
    string path=((string)link.Attribute("Target")??"").Replace("\\","/");
    path=path.StartsWith("/")?path.TrimStart('/'):"xl/"+path;
    if(!path.StartsWith("xl/worksheets/")||path.Contains(".."))continue;
    var data=Xml(z,path);
    var ar=new List<string[]>();bool formulas=false,hidden=false;
    foreach(var row in Tags(data,"row")){
     if(new[]{"1","true"}.Contains((string)row.Attribute("hidden"))){hidden=true;continue;}
     var line=new List<string>();int count=0;
     foreach(var c in row.Elements().Where(x=>x.Name.LocalName=="c")){
      var k=Column((string)c.Attribute("r"),count++);
      if(c.Elements().Any(x=>x.Name.LocalName=="f"))formulas=true;
      var type=(string)c.Attribute("t");
      var value=c.Elements().Where(x=>x.Name.LocalName=="v").Select(x=>x.Value).FirstOrDefault()??"";
      if(type=="s"){int i;if(!Int32.TryParse(value,out i)||i<0||i>=ss.Length)throw new InvalidDataException("工作簿文本索引无效。");value=ss[i];}
      else if(type=="inlineStr")value=Rich(c);
      else if(type=="b")value=value=="1"?"TRUE":"FALSE";
      if(String.IsNullOrWhiteSpace(value))continue;
      if(k>149||value.Length>10000||(characters+=value.Length)>650000)throw new InvalidDataException("内容过多，请缩减到预选班次。");
      while(line.Count<=k)line.Add("");
      line[k]=value.Trim();
     }
     if(line.Count>0)ar.Add(line.ToArray());
     if(ar.Count>3000)throw new InvalidDataException("表格过长，请只保留要选的课程。");
    }
    if(ar.Count>0)sheets.Add(new {name=(string)sheet.Attribute("name"),rows=ar,formulas=formulas,hidden=hidden});
    if(sheets.Count>16)throw new InvalidDataException("请把所需课表另存为单独的工作簿。");
   }
   if(sheets.Count==0)throw new InvalidDataException("未找到有内容的可见工作表。");
   return new {kind="xlsx",sheets=sheets};
  }
 }
 static async Task Wait(IAsyncInfo op){
  var t=DateTime.UtcNow.AddSeconds(24);
  while(op.Status==AsyncStatus.Started){
   if(DateTime.UtcNow>t){op.Cancel();throw new InvalidDataException("本机文字识别超时，请换用更小的截图。");}
   await Task.Delay(20).ConfigureAwait(false);
  }
  if(op.Status!=AsyncStatus.Completed)throw new InvalidDataException("Windows 无法打开这份文件，请确认文件完整且没有加密。");
 }
 static async Task<T> Result<T>(IAsyncOperation<T> op){await Wait(op);return op.GetResults();}
 static async Task<string> ImageText(IRandomAccessStream s,OcrEngine engine){
  s.Seek(0);
  BitmapDecoder dec=await Result(BitmapDecoder.CreateAsync(s));
  if(dec.PixelWidth<8||dec.PixelHeight<8||(long)dec.PixelWidth*dec.PixelHeight>30000000L)throw new InvalidDataException("截图过大或过小，请裁出课表区域。");
  double scale=Math.Min(Math.Min(2.0,2600d/Math.Max(dec.PixelWidth,dec.PixelHeight)),(double)OcrEngine.MaxImageDimension/Math.Max(dec.PixelWidth,dec.PixelHeight));
  var transform=new BitmapTransform{ScaledWidth=(uint)Math.Max(1,Math.Round(dec.PixelWidth*scale)),ScaledHeight=(uint)Math.Max(1,Math.Round(dec.PixelHeight*scale)),InterpolationMode=BitmapInterpolationMode.Fant};
  using(var bitmap=await Result(dec.GetSoftwareBitmapAsync(BitmapPixelFormat.Bgra8,BitmapAlphaMode.Premultiplied,transform,ExifOrientationMode.RespectExifOrientation,ColorManagementMode.DoNotColorManage))){
   var result=await Result(engine.RecognizeAsync(bitmap));
   var lines=new List<string>();
   foreach(var line in result.Lines){
    var text=line.Text.Trim();
    text=Regex.Replace(text,@"(?<=\p{IsCJKUnifiedIdeographs})\s+(?=\p{IsCJKUnifiedIdeographs})","");
    text=Regex.Replace(text,@"(?<=\d)\s+(?=\d(?!\d{3,}))","");
    lines.Add(text);
   }
   return String.Join("\n",lines.ToArray());
  }
 }
 static async Task<string> Ocr(byte[] raw,bool pdf){
  var engine=OcrEngine.TryCreateFromUserProfileLanguages();
  if(engine==null){foreach(var lang in OcrEngine.AvailableRecognizerLanguages){engine=OcrEngine.TryCreateFromLanguage(lang);if(engine!=null)break;}}
  if(engine==null)throw new InvalidDataException("Windows 未提供本机文字识别，请改用表格或粘贴文本。");
  using(var stream=new InMemoryRandomAccessStream()){
   using(var writer=new DataWriter(stream)){
    writer.WriteBytes(raw);var save=writer.StoreAsync();await Wait(save);save.GetResults();writer.DetachStream();
   }
   stream.Seek(0);string text="";
   if(!pdf)text=await ImageText(stream,engine);
   else{
    var doc=await Result(PdfDocument.LoadFromStreamAsync(stream));
    if(doc.PageCount>8)throw new InvalidDataException("请只提供包含课表的 PDF 页面，最多 8 页。");
    for(uint i=0;i<doc.PageCount;i++){
     using(var page=doc.GetPage(i))using(var s=new InMemoryRandomAccessStream()){
      double factor=2450d/Math.Max(page.Size.Height,page.Size.Width);
      var opt=new PdfPageRenderOptions {DestinationWidth=(uint)Math.Max(1,page.Size.Width*factor),DestinationHeight=(uint)Math.Max(1,page.Size.Height*factor)};
      var render=page.RenderToStreamAsync(s,opt);await Wait(render);render.GetResults();
      text+=await ImageText(s,engine)+"\n";
     }
    }
   }
   if(String.IsNullOrWhiteSpace(text))throw new InvalidDataException("没有识别到文字，请改用更清晰的课表截图。");
   return text.Trim();
  }
 }
}
}
