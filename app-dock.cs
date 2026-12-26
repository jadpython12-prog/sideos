using System;
using System.Diagnostics;
using System.Runtime.InteropServices;

class AppDock {
  delegate bool EnumProc(IntPtr hwnd, IntPtr data);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc callback, IntPtr data);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hwnd, int command);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr hwnd, uint msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
  static int Main(string[] args) {
    try {
      if (args[0] == "launch") {
        var process = Process.Start(new ProcessStartInfo(args[1]) { UseShellExecute = true });
        Console.WriteLine(process == null ? 0 : process.Id);
        return 0;
      }
      uint wanted = UInt32.Parse(args[1]);
      IntPtr found = IntPtr.Zero;
      EnumWindows(delegate(IntPtr hwnd, IntPtr unused) {
        uint pid;
        GetWindowThreadProcessId(hwnd, out pid);
        if (pid == wanted && IsWindowVisible(hwnd) && GetWindowTextLength(hwnd) > 0) {
          found = hwnd;
          return false;
        }
        return true;
      }, IntPtr.Zero);
      if (found == IntPtr.Zero) { Console.WriteLine("missing"); return 0; }
      switch (args[0]) {
        case "focus": if (IsIconic(found)) ShowWindow(found, 9); SetForegroundWindow(found); break;
        case "maximize": ShowWindow(found, 3); SetForegroundWindow(found); break;
        case "restore": ShowWindow(found, 9); SetForegroundWindow(found); break;
        case "close": PostMessage(found, 0x0010, IntPtr.Zero, IntPtr.Zero); break;
      }
      Console.WriteLine(IsZoomed(found) ? "maximized" : "normal");
      return 0;
    } catch (Exception e) { Console.Error.WriteLine(e.Message); return 1; }
  }
}
