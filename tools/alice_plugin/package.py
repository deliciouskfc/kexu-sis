"""Build a deterministic external plugin ZIP. On Windows, also embed it in a local installer."""
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "work" / "alice-market" / "plugins" / "kexu-sis"
FILES = """README.md alice-plugin.json board.mjs cart.mjs catalogue.mjs choices.mjs
curriculum.mjs draft.mjs icon.svg index.mjs late-add.mjs late-task.mjs plan.mjs
planner.mjs plugin.test.mjs registry.mjs requirements.json routes.mjs schedule-page.mjs
schedule.mjs sis-page.mjs teachers.mjs""".split()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def package():
    out = ROOT / "outputs" / "alice-plugin"
    tmp = ROOT / "work" / "tmp"
    for directory in (tmp, out):
        directory.mkdir(exist_ok=True, parents=True)
    for key in ("TEMP", "TMP", "TMPDIR"):
        os.environ[key] = str(tmp)
    manifest = json.loads((SOURCE / "alice-plugin.json").read_text(encoding="utf8"))
    version = manifest["version"]
    if manifest["id"] != SOURCE.name or not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("Unexpected plugin ID or version")
    files = {}
    for name in sorted(FILES):
        file = SOURCE / name
        if file.is_symlink() or file.resolve().parent != SOURCE.resolve() or not file.is_file():
            raise ValueError("Unexpected path: " + name)
        files[name] = file.read_bytes().replace(b"\r\n", b"\n")
    archive = out / ("kexu-sis-" + version + ".zip")
    with zipfile.ZipFile(archive, "w") as z:
        for name, data in files.items():
            item = zipfile.ZipInfo(SOURCE.name + "/" + name, (2026, 1, 1, 0, 0, 0))
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            z.writestr(item, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    artifacts = [archive]
    if "--zip-only" not in sys.argv and os.name == "nt":
        compiler = Path(os.environ["WINDIR"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
        installer = out / ("KeXu-Alice-Plugin-" + version + ".exe")
        with tempfile.TemporaryDirectory(dir=tmp) as build:
            generated = Path(build) / "Package.cs"
            table = "\n".join('    {"%s","%s"},' % (k, digest(v)) for k, v in files.items())
            generated.write_text(
                'using System.Collections.Generic;\n'
                '[assembly: System.Reflection.AssemblyVersion("%s.0")]\n'
                'internal static class Package {\n'
                '  internal const string Version = "%s";\n'
                '  internal const string Digest = "%s";\n'
                '  internal static readonly Dictionary<string,string> Files = new Dictionary<string,string> {\n'
                '%s\n  };\n}\n' % (version, version, digest(archive.read_bytes()), table),
                encoding="utf-8",
            )
            common = [
                str(compiler), "/nologo", "/optimize+", "/codepage:65001", "/utf8output",
                "/reference:System.IO.Compression.dll", "/reference:System.Windows.Forms.dll",
                "/reference:System.Web.Extensions.dll", "/resource:" + str(archive) + ",plugin.zip",
            ]
            sources = [str(generated), str(Path(__file__).with_name("Setup.cs"))]
            subprocess.run(common + [
                "/target:winexe", "/out:" + str(installer),
                "/win32icon:" + str(ROOT / "work/src/app.ico"),
            ] + sources, check=True, cwd=build)
            probe = Path(build) / "verify.exe"
            subprocess.run(common + [
                "/target:exe", "/main:SetupTests", "/out:" + str(probe),
                str(Path(__file__).with_name("SetupTests.cs")),
            ] + sources, check=True, cwd=build)
            subprocess.run([str(probe)], check=True, cwd=build)
        artifacts.append(installer)
    lines = [digest(file.read_bytes()) + "  " + file.name for file in artifacts]
    (out / "SHA256SUMS.txt").write_bytes(("\n".join(lines) + "\n").encode("ascii"))
    print("\n".join(lines))


if __name__ == "__main__":
    package()
