using System;
using System.Diagnostics;
using System.Drawing;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows.Forms;

// Only the Chrome process we started is eligible. The site can choose two
// detected displays, never a program, position, profile, URL or other window.
internal sealed class DisplayLayout {
    readonly int[] ids;
    readonly string token = Guid.NewGuid().ToString("N");
    readonly Regex request;
    internal DisplayLayout(int[] screens) {
        ids = screens;
        request = new Regex(@"^Booth2Lead \[(\d+),(?:(\d+),)?"+token+@"(?:-([a-f0-9]{16}))?\]");
    }
    internal string Hint { get { return ":" + token + ":" + String.Join(",",ids); } }
    internal static DisplayLayout Detect() {
        try {
            SetProcessDpiAwarenessContext(new IntPtr(-4)); // Physical pixels, including different scaling per monitor.
            var monitors = Screen.AllScreens;
            if (monitors.Length < 2) return null;
            var touch = TouchMonitor();
            var ordered = monitors.OrderByDescending(s => touch != IntPtr.Zero &&
                MonitorFromPoint(s.Bounds.Location,0) == touch).ThenByDescending(s => s.Primary);
            var numbers = ordered.Select(s => Number(s)).ToArray();
            if (numbers.Contains(0) || numbers.Distinct().Count()!=numbers.Length) return null;
            return new DisplayLayout(numbers);
        } catch (EntryPointNotFoundException) { return null; }
    }
    static int Number(Screen s) {
        int value;
        return Int32.TryParse(Regex.Match(s.DeviceName, @"\d+$").Value, out value) ? value : 0;
    }
    static IntPtr TouchMonitor() {
        uint count = 0;
        if (!GetPointerDevices(ref count,null) || count==0 || count>256) return IntPtr.Zero;
        var devices = new PointerDevice[count];
        if (!GetPointerDevices(ref count,devices)) return IntPtr.Zero;
        var screens = devices.Where(d => d.type==3 && d.monitor!=IntPtr.Zero).Select(d=>d.monitor).Distinct().ToArray();
        return screens.Length==1 ? screens[0] : IntPtr.Zero;
    }

    internal bool Parse(string title, out int show, out int tv, out string channel) {
        show = tv = 0;
        channel = null;
        var match = request.Match(title);
        if (!match.Success || !Int32.TryParse(match.Groups[1].Value,out show) || !ids.Contains(show)) return false;
        // Startup menu placement never starts a TV.
        if (!match.Groups[2].Success) return !match.Groups[3].Success;
        if (!match.Groups[3].Success || !Int32.TryParse(match.Groups[2].Value,out tv) ||
            show==tv || !ids.Contains(tv)) return false;
        channel = match.Groups[3].Value;
        return true;
    }

    // Both navigations use the same embedded origin and the same user-data-dir.
    internal static ProcessStartInfo BoardInfo(ProcessStartInfo launch, string channel) {
        if (!Regex.IsMatch(channel, @"\A[a-f0-9]{16}\z")) throw new ArgumentException("Invalid screen channel.");
        const string marker = "--kiosk \"";
        int pos = launch.Arguments.LastIndexOf(marker,StringComparison.Ordinal);
        if (pos<0) throw new ArgumentException("Full screen kiosk required.");
        var home = new Uri(launch.Arguments.Substring(pos+marker.Length).TrimEnd('"'));
        string url = new Uri(home,"board.html#tv-"+channel).AbsoluteUri;
        return new ProcessStartInfo(launch.FileName,launch.Arguments.Substring(0,pos)+"--kiosk --new-window \""+url+"\"") {
            UseShellExecute = false
        };
    }

    internal void Watch(Process chrome, ProcessStartInfo launch) {
        string requested = null;
        IntPtr placed = IntPtr.Zero;
        int settle = 0, menu = 0;
        while (!chrome.WaitForExit(400)) {
            IntPtr main=IntPtr.Zero, board=IntPtr.Zero;
            int show=0, tv=0;
            string channel=null;
            EnumWindows(delegate(IntPtr hwnd, IntPtr unused) {
                uint pid;
                GetWindowThreadProcessId(hwnd,out pid);
                if (pid!=chrome.Id || !IsWindowVisible(hwnd)) return true;
                var title = new StringBuilder(192);
                GetClassName(hwnd,title,title.Capacity);
                if (title.ToString()!="Chrome_WidgetWin_1") return true;
                GetWindowText(hwnd,title,title.Capacity);
                string text = title.ToString();
                if (requested!=null && text.StartsWith("Booth2Lead TV ["+requested+"]", StringComparison.Ordinal))
                    board=hwnd;
                if (main==IntPtr.Zero && Parse(text,out show,out tv,out channel)) main=hwnd;
                return true;
            }, IntPtr.Zero);
            bool changed = requested!=channel;
            if (main!=IntPtr.Zero && channel==null && menu!=show) {
                var target=Screen.AllScreens.FirstOrDefault(s=>Number(s)==show);
                if (target!=null) Place(main,target.Bounds);
                menu=show;
            } else if (channel!=null) menu=0;
            if (board!=IntPtr.Zero && (changed || GetSystemMetrics(80)<2)) {
                PostMessage(board,0x0010,IntPtr.Zero,IntPtr.Zero); // WM_CLOSE on our matching TV only.
                board=IntPtr.Zero;
            }
            if (changed) {
                requested=channel;
                placed=IntPtr.Zero;
                if (channel==null || GetSystemMetrics(80)<2) continue;
                try {
                    using (Process.Start(BoardInfo(launch,channel))) {}
                } catch (System.ComponentModel.Win32Exception) {
                    // The chooser offers manual placement when the TV does not respond.
                }
            }
            if (board==IntPtr.Zero || main==IntPtr.Zero) continue;
            if (placed!=board) { placed=board; settle=3; }
            if (settle==0) continue;
            // Chrome can restore its first window bounds again during startup.
            var monitors = Screen.AllScreens;
            var a=monitors.FirstOrDefault(s=>Number(s)==show);
            var b=monitors.FirstOrDefault(s=>Number(s)==tv);
            if (a==null || b==null || a.Bounds.IntersectsWith(b.Bounds)) continue;
            Place(main,a.Bounds);
            Place(board,b.Bounds);
            if (settle--==3 && GetForegroundWindow()==board) SetForegroundWindow(main);
        }
    }
    static void Place(IntPtr window, Rectangle area) {
        SetWindowPos(window,IntPtr.Zero,area.X,area.Y,area.Width,area.Height,0x0014); // preserve focus and z-order
    }

    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct PointerDevice {
        public uint orientation;
        public IntPtr device;
        public uint type;
        public IntPtr monitor;
        public uint cursor;
        public ushort contacts;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=520)] public string product;
    }
    delegate bool Callback(IntPtr hwnd,IntPtr data);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern bool GetPointerDevices(ref uint count,[Out] PointerDevice[] devices);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(Point point,uint flags);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback callback,IntPtr data);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int index);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd,StringBuilder text,int size);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd,StringBuilder text,int size);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hwnd,IntPtr after,int x,int y,int width,int height,uint flags);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr hwnd,uint msg,IntPtr w,IntPtr l);
}
