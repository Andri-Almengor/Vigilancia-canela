using System.Threading;
namespace Canela.Desktop;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length == 1 && args[0] == "--self-test") return DesktopPolicy.SelfTest();
        using var instance = new Mutex(true, @"Local\VigilanciaCanela.Desktop.7f824a57", out var first);
        if (!first)
        {
            MessageBox.Show("Vigilancia Canela ya está abierta. Busca su icono en la bandeja del sistema.", "Vigilancia Canela");
            return 0;
        }
        ApplicationConfiguration.Initialize();
        Application.Run(new StationWindow());
        GC.KeepAlive(instance);
        return 0;
    }
}
