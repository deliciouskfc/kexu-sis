// Compiled on Windows by package.py. No elevation, network, registry writes or Alice restart.
using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Security.Cryptography;

[assembly: AssemblyTitle("课序 · THZH Alice 插件安装助手")]
[assembly: AssemblyProduct("KeXu SIS")]
[assembly: AssemblyCompany("deliciouskfc")]

internal static class KeXuSetup {
    const string Id = "kexu-sis";
    const string Manifest = "alice-plugin.json";
    const string Title = "课序 · Alice 插件 " + Package.Version;
    static readonly StringComparer Win = StringComparer.OrdinalIgnoreCase;

    static void Require(bool condition, string reason) {
        if (!condition) throw new InvalidOperationException(reason);
    }

    static void PlainDirectory(string path) {
        Require(Directory.Exists(path) && (File.GetAttributes(path) & FileAttributes.ReparsePoint) == 0,
            "需要普通文件夹，请勿使用链接或目录联接。\n" + path);
    }

    static bool Exists(string path) {
        try {
            var a = File.GetAttributes(path);
            Require((a & FileAttributes.ReparsePoint) == 0, "发现链接，已停止。\n" + path);
            return true;
        } catch (FileNotFoundException) { return false; }
          catch (DirectoryNotFoundException) { return false; }
    }

    static void EnsureDirectory(string path) {
        if (!Exists(path)) Directory.CreateDirectory(path);
        PlainDirectory(path);
    }

    static string Hash(Stream stream) {
        using (var sha = SHA256.Create()) {
            return BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "").ToLowerInvariant();
        }
    }

    static string ReadVersion(string dir) {
        var path = Path.Combine(dir, Manifest);
        Require(Exists(path) && new FileInfo(path).Length <= 65536,
            "同名目录里没有有效的课序清单。已保留原目录。");
        var data = new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(
            File.ReadAllText(path, Encoding.UTF8));
        Require(data != null && data.ContainsKey("id") && (string)data["id"] == Id &&
            data.ContainsKey("version"), "同名目录不属于课序，已保留原目录。");
        return (string)data["version"];
    }

    static bool Matches(string dir) {
        if (Directory.GetFileSystemEntries(dir).Length != Package.Files.Count) return false;
        foreach (var f in Package.Files) {
            var path = Path.Combine(dir,f.Key);
            if (!Exists(path) || !File.Exists(path)) return false;
            using (var stream = File.OpenRead(path)) if (Hash(stream) != f.Value) return false;
        }
        return true;
    }

    static void Extract(string staging) {
        using (var data = Assembly.GetExecutingAssembly().GetManifestResourceStream("plugin.zip")) {
            Require(data != null && Hash(data) == Package.Digest, "安装包校验失败。请重新下载。");
            data.Position = 0;
            using (var archive = new ZipArchive(data, ZipArchiveMode.Read)) {
                var names = new HashSet<string>(Win);
                foreach (var entry in archive.Entries) {
                    var name = entry.Name;
                    Require(entry.FullName == Id + "/" + name && Package.Files.ContainsKey(name) &&
                        names.Add(name), "插件文件列表异常。");
                    using (var input = entry.Open())
                    using (var output = new FileStream(Path.Combine(staging,name), FileMode.CreateNew))
                        input.CopyTo(output);
                }
            }
        }
        Require(Matches(staging) && ReadVersion(staging) == Package.Version,
            "插件文件不完整，请重新下载。");
    }

    // Always prepare outside the scanned root. Moving the old copy there first
    // avoids two copies being registered. Leave earlier versions untouched.
    internal static string Install(string home) {
        PlainDirectory(home);
        var root = Path.Combine(home,".thzh-alice");
        var plugins = Path.Combine(root,"plugins");
        var dest = Path.Combine(plugins,Id);
        EnsureDirectory(root);
        EnsureDirectory(plugins);
        var pointers = Path.Combine(plugins,"pointers");
        if (Exists(pointers)) {
            PlainDirectory(pointers);
            Require(!Exists(Path.Combine(pointers,Id)), "已检测到市场管理的课序，请在插件中心更新。");
        }
        Require(!Exists(Path.Combine(plugins,Id+".mjs")), "同名的单文件插件已存在，请先核对。");
        var update = Exists(dest);
        if (update) {
            PlainDirectory(dest);
            var version = ReadVersion(dest);
            Version previous;
            Require(Version.TryParse(version, out previous) && previous <= new Version(Package.Version),
                "已安装更新的版本，或版本信息异常。已保留原目录。");
            if (Matches(dest)) return "当前已安装相同版本，无需重复安装。";
        }

        var suffix = DateTime.Now.ToString("yyyyMMdd-HHmmss") + "-" + Guid.NewGuid().ToString("N");
        var staging = Path.Combine(root,".kexu-stage-" + suffix);
        var backup = Path.Combine(root,"kexu-sis-backup-" + suffix);
        Require(!Exists(staging) && !Exists(backup), "临时文件夹已存在，请重试。");
        EnsureDirectory(staging);
        try {
            Extract(staging);
            if (update) Directory.Move(dest,backup);
            try {
                Directory.Move(staging,dest);
            } catch {
                if (update && !Exists(dest)) Directory.Move(backup,dest);
                throw;
            }
            return update ? "已更新。旧版完整保留在\n" + backup : "课序插件文件已安装。";
        } finally {
            // Remove only our allowlisted staged files on a failed extraction.
            if (Directory.Exists(staging)) {
                PlainDirectory(staging);
                foreach (var name in Package.Files.Keys) {
                    var file = Path.Combine(staging,name);
                    if (Exists(file)) File.Delete(file);
                }
                Directory.Delete(staging, false);
            }
        }
    }

    [STAThread]
    static int Main() {
        Application.EnableVisualStyles();
        try {
            var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            Require(!String.IsNullOrEmpty(home) && Path.IsPathRooted(home), "未能定位当前账户的主目录。");
            var path = Path.Combine(home,".thzh-alice","plugins",Id);
            var prompt = "为当前账户安装课序 " + Package.Version + "？\n\n安装位置\n" + path +
                "\n\n这是 THZH Alice 的默认外部插件目录。已有手动安装的课序将先备份。" +
                "如正在使用旧版，请先在插件中心停用它。\n\n不会更改其他插件、登录学校或自动启用。";
            if (MessageBox.Show(prompt,Title,MessageBoxButtons.OKCancel,MessageBoxIcon.Information)
                != DialogResult.OK) return 0;
            var status = Install(home);
            MessageBox.Show(status +
                "\n\n1. 打开 THZH Alice → 插件中心 → 已安装。\n2. 点「重扫外部插件」，启用「课序」。" +
                "\n3. 打开「详情」保存配置，在左侧「课序」读取修读计划。",
                Title,MessageBoxButtons.OK,MessageBoxIcon.Information);
            return 0;
        } catch (Exception ex) {
            MessageBox.Show("未能安装。\n" + ex.Message,Title,MessageBoxButtons.OK,MessageBoxIcon.Warning);
            return 1;
        }
    }
}
