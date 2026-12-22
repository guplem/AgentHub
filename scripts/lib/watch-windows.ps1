# Writes each window that shows for the first time while this script runs, as "class|title|program",
# so a test can prove that no console flashed. It writes "ready" first, and ends when the file in
# WATCH_FILE is gone. It looks about 100 times a second.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
public static class WindowWatch {
  delegate bool Each(IntPtr window, IntPtr data);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr data);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder text, int size);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int size);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern uint ExtractIconEx(string file, int index, IntPtr large, IntPtr small, uint count);
  public static uint IconsIn(string file) { return ExtractIconEx(file, -1, IntPtr.Zero, IntPtr.Zero, 0); }
  public static void Run(string file) {
    var seen = new HashSet<IntPtr>();
    bool first = true;
    Each each = (window, data) => {
      if (!IsWindowVisible(window) || !seen.Add(window) || first) return true;
      var name = new StringBuilder(256); GetClassName(window, name, 256);
      var title = new StringBuilder(256); GetWindowText(window, title, 256);
      uint pid; GetWindowThreadProcessId(window, out pid);
      string program = "?";
      try { program = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName; } catch { }
      Console.WriteLine(name + "|" + title + "|" + program);
      return true;
    };
    EnumWindows(each, IntPtr.Zero);
    first = false;
    Console.WriteLine("ready");
    while (File.Exists(file)) { EnumWindows(each, IntPtr.Zero); System.Threading.Thread.Sleep(10); }
  }
}
'@
if ($env:WATCH_ICON) { Write-Output ('icons:' + [WindowWatch]::IconsIn($env:WATCH_ICON)); return }
[WindowWatch]::Run($env:WATCH_FILE)
