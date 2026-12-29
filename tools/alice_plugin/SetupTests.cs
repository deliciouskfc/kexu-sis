// Compiled only into the temporary test program, never the installer.
// The tests run inside a new directory in work/tmp, not a real Alice profile.
using System;
using System.IO;
using System.Text;

internal static class SetupTests {
    static void Check(bool ok) {
        if (!ok) throw new Exception("Installer assertion failed.");
    }

    static void ExpectStop(string home) {
        bool stopped = false;
        try { KeXuSetup.Install(home); } catch (InvalidOperationException) { stopped = true; }
        Check(stopped);
    }

    public static void Main() {
        var home = Directory.CreateDirectory(Path.GetFullPath("课序 test " + Guid.NewGuid().ToString("N"))).FullName;
        var root = Path.Combine(home,".thzh-alice");
        var plugins = Path.Combine(root,"plugins");
        var dir = Path.Combine(plugins,"kexu-sis");
        var manifest = Path.Combine(dir,"alice-plugin.json");
        var other = Path.Combine(plugins,"other.mjs");
#if WORKSPACE
        var appDir=Path.Combine(home,"outputs","alice-page");
        var app=KeXuSetup.InstallPage(appDir);
        Check(File.Exists(app) && KeXuSetup.InstallPage(appDir)==app);
        File.WriteAllText(app,"test-other-file");
        bool rejected=false;
        try{KeXuSetup.InstallPage(appDir);}catch(InvalidOperationException){rejected=true;}
        Check(rejected && File.ReadAllText(app)=="test-other-file");
        Console.WriteLine("PASS versioned workspace deployment, identical re-install and altered binary rejection.");
#endif

        Check(KeXuSetup.Install(home).Contains("已安装"));
        Check(File.Exists(manifest) && File.Exists(Path.Combine(dir,"icon.svg")));
        Check(KeXuSetup.Install(home).Contains("相同版本"));
        File.WriteAllText(other,"other");
        File.WriteAllText(manifest,"{\"id\":\"kexu-sis\",\"version\":\"1.2.0\"}");
        File.WriteAllText(Path.Combine(dir,"keep.txt"),"prior");
        Check(KeXuSetup.Install(home).Contains("已更新"));
        var backup = Directory.GetDirectories(root,"kexu-sis-backup-*");
        Check(backup.Length == 1 && File.ReadAllText(Path.Combine(backup[0],"keep.txt")) == "prior");
        Check(File.ReadAllText(other) == "other" && !File.Exists(Path.Combine(dir,"keep.txt")));
        Check(KeXuSetup.Install(home).Contains("相同版本"));
        File.WriteAllText(manifest,"{\"id\":\"other\",\"version\":\"1.2.0\"}");
        ExpectStop(home);
        File.WriteAllText(manifest,"{\"id\":\"kexu-sis\",\"version\":\"99.0.0\"}");
        ExpectStop(home);
        File.WriteAllText(manifest,"{\"id\":\"kexu-sis\",\"version\":\"1.2.0\"}");
        Directory.CreateDirectory(Path.Combine(plugins,"pointers","kexu-sis"));
        ExpectStop(home);
        Check(Directory.GetDirectories(root,".kexu-stage-*").Length == 0);
        Check(Directory.GetDirectories(root,"kexu-sis-backup-*").Length == 1);
        Check(File.ReadAllText(other) == "other");
        Console.WriteLine("PASS Windows installer: Unicode paths, initial install, repeat, upgrade with backup, other files, ID, downgrade, market conflict.");
    }
}
