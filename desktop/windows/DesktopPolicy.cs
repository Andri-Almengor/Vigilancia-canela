using System.Text.Json;
namespace Canela.Desktop;

internal static class DesktopPolicy
{
    internal const string AppUrl = "https://vigilancia-canela.onrender.com/";
    internal static bool Trusted(string? value)
    {
        return Uri.TryCreate(value, UriKind.Absolute, out var uri) &&
            uri.Scheme == Uri.UriSchemeHttps &&
            uri.IdnHost.Equals("vigilancia-canela.onrender.com", StringComparison.OrdinalIgnoreCase) &&
            uri.IsDefaultPort && string.IsNullOrEmpty(uri.UserInfo);
    }
    internal static bool StationActive(string? json) => json == "true";
    internal static bool PreventSleep(bool optedIn, bool stationActive) => optedIn && stationActive;
    internal static bool FreshState(long last, long now) => last >= 0 && now >= last && now - last <= 60000;
    internal static int SelfTest()
    {
        if (!Trusted(AppUrl) || !Trusted(AppUrl + "#vincular=abc") ||
            Trusted("http://vigilancia-canela.onrender.com/") ||
            Trusted("https://vigilancia-canela.onrender.com.evil.test/") ||
            Trusted("https://vigilancia-canela.onrender.com:444/") ||
            Trusted("https://someone@vigilancia-canela.onrender.com/") ||
            Trusted("file:///C:/test") || Trusted(null)) return 1;
        if (!StationActive("true") || StationActive("false") || StationActive("\"true\"") ||
            StationActive(null) || !PreventSleep(true, true) ||
            PreventSleep(false, true) || PreventSleep(true, false)) return 2;
        if (!FreshState(1000,61000) || FreshState(1000,61001) || FreshState(long.MinValue,1000) || FreshState(1000,999)) return 3;
        return 0;
    }
}
