using System;
using System.Diagnostics;

internal static class KioskTests {
    static void Check(bool valid) {
        if (!valid) throw new Exception("Unexpected Chrome options.");
    }
    static void Reject(params string[] args) {
        try { Kiosk.LaunchInfo(args); }
        catch (ArgumentException) { return; }
        throw new Exception("Unexpected arguments accepted.");
    }
    static int Main() {
        var normal=Kiosk.LaunchInfo(new string[0]);
        string fullscreen=normal.Arguments;
        Check(fullscreen.Contains("--kiosk \"") && !fullscreen.Contains("--app="));
        Check(Kiosk.LaunchInfo(new []{"--kiosk"}).Arguments==fullscreen);
        var windows=Kiosk.LaunchInfo(new []{"--windowed"});
        Check(fullscreen.Contains("--autoplay-policy=no-user-gesture-required "));
        Check(windows.Arguments.Contains("--autoplay-policy=no-user-gesture-required "));
        Check(windows.FileName==normal.FileName && !normal.UseShellExecute);
        Check(windows.Arguments.Contains("--app=\"") && !windows.Arguments.Contains("--kiosk "));
        Check(windows.Arguments.Contains("--window-size=1280,800"));
        Check(windows.Arguments.Split('"')[1]==fullscreen.Split('"')[1]);
        Check(windows.Arguments.Split('"')[3]==fullscreen.Split('"')[3]);
        Check(new Uri(fullscreen.Split('"')[3]).AbsolutePath=="/app/");
        Check(new Uri(fullscreen.Split('"')[3]).Fragment=="#desktop");
        var layout = new DisplayLayout(new []{3,2});
        int id,a,b;
        string channel;
        var dual = Kiosk.LaunchInfo(new []{"--kiosk","--profile=2"},out id,layout);
        var hint = new Uri(dual.Arguments.Split('"')[3]).Fragment;
        Check(hint=="#desktop"+layout.Hint && hint.EndsWith(":3,2"));
        var token=hint.Split(':')[1];
        string tag="Booth2Lead [3,2,"+token+"-1234567890abcdef] - Google Chrome";
        Check(layout.Parse(tag,out a,out b,out channel) && a==3 && b==2);
        var companion = DisplayLayout.BoardInfo(dual,channel);
        Check(dual.Arguments.Split('"')[1]==companion.Arguments.Split('"')[1]);
        Check(companion.Arguments.Contains("--kiosk --new-window ") && !companion.UseShellExecute);
        Check(new Uri(companion.Arguments.Split('"')[3])==new Uri(new Uri(dual.Arguments.Split('"')[3]),"board.html"));
        Check(companion.Arguments.EndsWith("/app/board.html#tv-1234567890abcdef\""));
        Check(!layout.Parse(tag.Replace("3,2","3,3"),out a,out b,out channel));
        Check(!layout.Parse(tag.Replace("3,2","4,2"),out a,out b,out channel));
        Check(!layout.Parse(tag.Replace(token,"invalid"),out a,out b,out channel));
        Check(!layout.Parse("Other "+tag,out a,out b,out channel));
        Check(Kiosk.LaunchInfo(new []{"--windowed"},out id,layout).Arguments==windows.Arguments);
        Console.WriteLine("PASS distinct physical screens, launch tag, TV URL and shared profile");
        Check(Kiosk.LaunchInfo(new []{"--profile=1"}).Arguments==fullscreen);
        string second=Kiosk.LaunchInfo(new []{"--kiosk","--profile=2"}).Arguments;
        Check(second.Split('"')[1]==fullscreen.Split('"')[1]+"-2");
        Check(second.Split('"')[3]==fullscreen.Split('"')[3]);
        Check(Kiosk.LaunchInfo(new []{"--profile=2","--windowed"}).Arguments.Split('"')[1]==second.Split('"')[1]);
        Reject("--profile=0");
        Reject("--profile=02");
        Reject("--profile=1","--profile=2");
        Reject("--profile=../../other");
        Reject("--profile=2 --disable-web-security");
        Reject("--profile=2","--width=1280");
        string portrait=Kiosk.LaunchInfo(new []{"--windowed","--height=1280","--width=720","--x=-720","--y=50"}).Arguments;
        Check(portrait.Contains("--window-size=720,1280 --window-position=-720,50 "));
        Reject("--width=1440");
        Reject("--kiosk","--windowed");
        Reject("--windowed","--width=300");
        Reject("--windowed","--x=1 --other");
        Reject("--windowed","--height=640","--height=840");
        Reject("https://example.invalid/");
        Console.WriteLine("PASS kiosk, window, dimensions, portrait, separate profiles, legacy profile and input validation");
        return 0;
    }
}
