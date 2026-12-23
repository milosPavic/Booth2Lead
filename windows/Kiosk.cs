using System;
using System.IO;
using System.Diagnostics;
using System.Threading;
using System.Windows.Forms;
using System.Reflection;
using System.Globalization;
using System.Collections.Generic;
[assembly: AssemblyTitle("Booth2Lead Kiosk")]
[assembly: AssemblyProduct("Booth2Lead Kiosk")]
[assembly: AssemblyVersion("1.1.0.0")]

internal static class Kiosk {
    static string FindChrome() {
        foreach (var folder in new [] {
            Environment.SpecialFolder.ProgramFiles, Environment.SpecialFolder.ProgramFilesX86,
            Environment.SpecialFolder.LocalApplicationData
        }) {
            string root = Environment.GetFolderPath(folder);
            if (String.IsNullOrWhiteSpace(root)) continue;
            string chrome = Path.Combine(root, @"Google\Chrome\Application\chrome.exe");
            if (File.Exists(chrome) && FileVersionInfo.GetVersionInfo(chrome).ProductName == "Google Chrome") return chrome;
        }
        throw new FileNotFoundException("Install Google Chrome on this PC before starting Booth2Lead Kiosk.");
    }

    static int Number(string text, int min, int max) {
        int n;
        if (!Int32.TryParse(text,NumberStyles.AllowLeadingSign,CultureInfo.InvariantCulture,out n) || n<min || n>max)
            throw new ArgumentException("Invalid window dimension or position.");
        return n;
    }

    internal static ProcessStartInfo LaunchInfo(string[] args) {
        int unused;
        return LaunchInfo(args, out unused, null);
    }
    internal static ProcessStartInfo LaunchInfo(string[] args, out int profileId, DisplayLayout layout) {
        bool windowed = false, kiosk = false;
        int width=1280, height=800, x=0, y=0;
        profileId=1;
        var keys = new HashSet<string>();
        foreach (string arg in args) {
            if (arg == "--check") continue;
            var parts = arg.Split(new [] {'='},2);
            if (!keys.Add(parts[0])) throw new ArgumentException("Duplicate option.");
            if (arg == "--windowed") { windowed=true; continue; }
            if (arg == "--kiosk") { kiosk=true; continue; }
            if (parts.Length!=2) throw new ArgumentException("Use --windowed or --kiosk.");
            switch (parts[0]) {
                case "--profile":
                    if (!Int32.TryParse(parts[1],NumberStyles.None,CultureInfo.InvariantCulture,out profileId)
                        || profileId < 1 || profileId > 9999 || parts[1]!=profileId.ToString(CultureInfo.InvariantCulture))
                        throw new ArgumentException("Use a profile number from 1 to 9999.");
                    break;
                case "--width": width=Number(parts[1],360,16384); break;
                case "--height": height=Number(parts[1],320,16384); break;
                case "--x": x=Number(parts[1],-32768,32767); break;
                case "--y": y=Number(parts[1],-32768,32767); break;
                default: throw new ArgumentException("Unsupported option.");
            }
        }
        if ((kiosk && windowed) || (!windowed && keys.Overlaps(new [] {"--width","--height","--x","--y"})))
            throw new ArgumentException("Size and position require --windowed. Choose one mode.");
        string address;
        using (var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("VisitorUrl"))
        using (var reader=new StreamReader(stream)) address=reader.ReadToEnd().Trim();
        var url = new Uri(address,UriKind.Absolute);
        if ((url.Scheme!="https" && !(url.Scheme=="http" && url.IsLoopback)) ||
            url.UserInfo!="" || url.Query!="" || url.Fragment!="" || url.AbsolutePath!="/app/")
            throw new InvalidOperationException("Invalid kiosk configuration.");
        string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                                      @"Booth2Lead\Kiosk");
        // Keep existing installations in profile 1. Other profiles are siblings, never children.
        if (profileId != 1) profile += "-" + profileId.ToString(CultureInfo.InvariantCulture);
        // Only the dedicated display process gets this switch. Each show's video
        // still starts muted unless its exhibitor explicitly enables sound.
        string flags = "--autoplay-policy=no-user-gesture-required --no-first-run --no-default-browser-check --disable-extensions --disable-pinch " +
                       "--overscroll-history-navigation=0 --user-data-dir=\"" + profile + "\" ";
        // A local UI hint for first-time offline setup. Never used for authentication.
        string launchUrl = url.AbsoluteUri + "#desktop";
        if (windowed) {
            flags += String.Format(CultureInfo.InvariantCulture,"--window-size={0},{1} ",width,height);
            if (keys.Contains("--x") || keys.Contains("--y"))
                flags += String.Format(CultureInfo.InvariantCulture,"--window-position={0},{1} ",x,y);
            flags += "--app=\"" + launchUrl + "\"";
        } else {
            if (layout != null) launchUrl += layout.Hint;
            flags += "--kiosk \"" + launchUrl + "\"";
        }
        return new ProcessStartInfo(FindChrome(), flags) { UseShellExecute = false };
    }

    [STAThread]
    static int Main(string[] args) {
        bool check = Array.IndexOf(args,"--check")>=0;
        try {
            int profileId;
            var layout = check || Array.IndexOf(args,"--windowed") >= 0 ? null : DisplayLayout.Detect();
            var info = LaunchInfo(args, out profileId, layout);
            if (check) return 0;
            bool first;
            string suffix = profileId == 1 ? "" : "-" + profileId.ToString(CultureInfo.InvariantCulture);
            using (var gate = new Mutex(true, @"Local\Booth2LeadKioskDesktop" + suffix, out first)) {
                if (!first) return 0;
                using (var chrome = Process.Start(info)) {
                    if (chrome == null) throw new InvalidOperationException("Google Chrome could not start.");
                    if (layout != null) layout.Watch(chrome, info);
                    chrome.WaitForExit();
                }
            }
            return 0;
        } catch (Exception err) {
            if (!check) MessageBox.Show(err.Message, "Booth2Lead Kiosk", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return 1;
        }
    }
}
