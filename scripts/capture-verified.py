#!/usr/bin/env python3
"""Capture actual Android screens, with UI validation before each capture."""
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
os.chdir(ROOT)
os.environ["PATH"] = str(Path.home() / "Library/Android/sdk/platform-tools") + ":" + os.environ["PATH"]
PKG = "com.jeevanv.dailyticksrelease"
RELEASE = "https://github.com/jeevankag2006-tech/task-7-dailyticks-release-jeevan-20261215-021450/releases/tag/v1.0.0"

def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=45)

def nodes():
    for attempt in range(3):
        try:
            adb("shell", "uiautomator", "dump", "/sdcard/workora-ui.xml")
            root = ET.fromstring(adb("shell", "cat", "/sdcard/workora-ui.xml"))
            return [n for n in root.iter("node") if n.get("package") == PKG]
        except (subprocess.SubprocessError, ET.ParseError):
            time.sleep(1)
    return []

def labels(n):
    return [n.get("text", ""), n.get("content-desc", "")]

def has(ns, label):
    return any(label.lower() in v.lower() for n in ns for v in labels(n))

def list_screen(ns):
    return has(ns, "New habit") and has(ns, "Settings") and not has(ns, "Your data")

def detail_screen(ns):
    return has(ns, "Best streak") and has(ns, "The last 7 days")

def settings_screen(ns):
    return has(ns, "Your data") and has(ns, "Delete all habits")

def wait_screen(predicate, seconds=18):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        ns = nodes()
        if predicate(ns):
            return ns
        time.sleep(1)
    return None

def ensure(predicate, instruction):
    ns = wait_screen(predicate, 8)
    while ns is None:
        print("\nAutomatic navigation did not reach:", instruction)
        print("Unlock phone, open that screen with scrcpy or phone, then press Enter.")
        print("ADB taps can be blocked by Realme security settings.")
        if input("Enter to retry, q to stop: ").strip().lower() == "q":
            raise SystemExit("Stopped without replacing screenshots.")
        ns = wait_screen(predicate)
    return ns

def tap_node(n):
    x1,y1,x2,y2 = map(int,re.findall(r"\d+", n.get("bounds","")))
    adb("shell","input","tap",str((x1+x2)//2),str((y1+y2)//2))
    time.sleep(1.5)

def tap_label(ns,label):
    for n in ns:
        if any(v.casefold() == label.casefold() for v in labels(n)):
            tap_node(n)
            return True
    return False

def launch_list():
    adb("shell","am","force-stop",PKG)
    adb("shell","am","start","-W","-n",PKG+"/.MainActivity")
    return ensure(list_screen,"Daily Ticks habit list")

def open_detail(ns):
    for n in ns:
        if any("done today:" in v.lower() for v in labels(n)):
            name = next(v.split(":",1)[1].strip() for v in labels(n) if "done today:" in v.lower())
            for row in ns:
                if row is not n and any(v == name or v.startswith(name+",") or v.startswith(name+" ") for v in labels(row)):
                    tap_node(row)
                    return
            x1,y1,x2,y2 = map(int,re.findall(r"\d+",n.get("bounds","")))
            adb("shell","input","tap",str(max(20,x1//2)),str((y1+y2)//2))
            return
    for n in ns:
        if any("opens this habit" in v.lower() for v in labels(n)):
            tap_node(n)
            return
    print("No identifiable habit row. Open a sample habit manually if prompted.")

def capture(path):
    raw = path.with_suffix(".png")
    raw.write_bytes(adb("exec-out","screencap","-p"))
    subprocess.run(["sips","-s","format","jpeg",str(raw),"--out",str(path)],check=True,stdout=subprocess.DEVNULL)

print(adb("get-state").decode().strip())
with tempfile.TemporaryDirectory() as td:
    tmp = Path(td)
    files = [tmp / ("screenshot-%d.jpg" % i) for i in (1,2,3)]
    ns = launch_list()
    if has(ns,"Start with three examples"):
        tap_label(ns,"Start with three examples")
        ns = ensure(lambda n: list_screen(n) and not has(n,"Start with three examples"),"habit list with example habits")
    capture(files[0])
    print("1/3 Verified habit list")
    open_detail(ns)
    ensure(detail_screen,"habit detail with Best streak and The last 7 days")
    capture(files[1])
    print("2/3 Verified habit detail")
    ns = launch_list()
    tap_label(ns,"Settings")
    ensure(settings_screen,"Settings with Your data and Delete all habits")
    capture(files[2])
    print("3/3 Verified Settings")
    if len({hashlib.sha256(p.read_bytes()).hexdigest() for p in files}) != 3:
        raise SystemExit("Duplicate screenshot: nothing replaced.")
    subprocess.run(["open",*map(str,files)],check=True)
    if input("Confirm all 3 images show the correct app screens, no private data [y/n]: ").lower().strip() != "y":
        raise SystemExit("Stopped without replacing files.")
    dest = ROOT / "store"
    dest.mkdir(exist_ok=True)
    for p in files:
        shutil.copy2(p,dest/p.name)

p = ROOT / "store-listing.md"
t = p.read_text()
a,b = t.index("## Screenshots"),t.index("## Release build")
p.write_text(t[:a]+"## Screenshots\n\n![Habit list](store/screenshot-1.jpg)\n![Habit detail](store/screenshot-2.jpg)\n![Settings](store/screenshot-3.jpg)\n\n"+t[b:])
t = p.read_text()
t = re.sub(r"(?m)^- APK on Google Drive:.*$", "- APK on GitHub Releases: "+RELEASE+"\n- Google Drive: Not supplied (GitHub-only submission).",t)
p.write_text(t)
result = subprocess.run(["node","check.mjs"],capture_output=True,text=True)
print(result.stdout,result.stderr)
if "13 of 14 checks passed." not in result.stdout and "14 of 14 checks passed." not in result.stdout:
    raise SystemExit("Checker still has an unexpected failure; inspect output before pushing.")
(ROOT/"docs/check-results.txt").write_text(result.stdout+result.stderr)
readme = ROOT/"README.md"
text = readme.read_text()
text = text.replace("![Checks](https://img.shields.io/badge/Original_checker-12%2F14_passed-orange)","")
text = text.replace("**Screen recording:** Pending real Android recording and publication.","**Android APK:** [Download the signed v1.0.0 release]("+RELEASE+").")
text = re.sub(r"(?s)## Quality assurance\n.*?(?=\n## Record and publish)", "## Quality assurance\n\nSee [original checker output](docs/check-results.txt). The GitHub-only submission does not satisfy the original Google Drive-specific check. Three real Android screenshots are linked in the [store listing](store-listing.md). Full two-size functional testing must be verified separately.\n",text)
text = re.sub(r"(?s)## Release evidence\n.*?(?=\n## Credits)", "## Release evidence\n\n- [Signed APK on GitHub Releases]("+RELEASE+")\n- [Store listing and actual Android screenshots](store-listing.md)\n- [Release checklist](docs/RELEASE.md)\n\nNo Google Drive upload is included.\n",text)
readme.write_text(text)
print("\nScreenshot and documentation files ready to commit.")
