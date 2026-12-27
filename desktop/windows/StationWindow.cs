using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;
using System.Runtime.InteropServices;
namespace Canela.Desktop;

internal sealed class StationWindow : Form
{
    private const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string SettingsKey = @"Software\VigilanciaCanela\Desktop";
    private const string RunName = "VigilanciaCanela";
    private const uint Continuous = 0x80000000, SystemRequired = 0x00000001;
    [DllImport("kernel32.dll")]
    private static extern uint SetThreadExecutionState(uint flags);

    private readonly Panel host = new() { Dock = DockStyle.Fill };
    private readonly Label status = new() { AutoSize = true, Text = "Iniciando estación…" };
    private readonly ToolStripMenuItem startup = new("Iniciar al entrar en Windows") { CheckOnClick = false };
    private readonly ToolStripMenuItem keepAwake = new("Evitar suspensión mientras el modo cámara esté activo") { CheckOnClick = false };
    private readonly NotifyIcon tray;
    private readonly Icon appIcon;
    private readonly System.Windows.Forms.Timer timer = new() { Interval = 5000 };
    private WebView2? view;
    private bool stationActive, sleepHeld, closing, ticking, initializing, recreate;
    private DateTime retryAfter = DateTime.MaxValue;
    private long lastConfirmedState = long.MinValue;

    internal StationWindow()
    {
        Text = "Vigilancia Canela · Estación Windows";
        Width = 1100; Height = 800; MinimumSize = new Size(420, 420);
        StartPosition = FormStartPosition.CenterScreen;
        appIcon = new Icon(Path.Combine(AppContext.BaseDirectory, "canela.ico"));
        Icon = appIcon;
        var bar = new FlowLayoutPanel { Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(8), WrapContents = true };
        var hide = new Button { Text = "Minimizar a bandeja", AutoSize = true };
        var reload = new Button { Text = "Recargar", AutoSize = true };
        var settings = new Button { Text = "Opciones de Windows", AutoSize = true };
        bar.Controls.AddRange([hide, reload, settings, status]);
        Controls.Add(host); Controls.Add(bar);
        var menu = new ContextMenuStrip();
        menu.Items.Add("Mostrar Vigilancia Canela", null, (_, _) => Reveal());
        menu.Items.Add(startup); menu.Items.Add(keepAwake);
        menu.Items.Add("Recargar aplicación", null, (_, _) => Reload());
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Salir de la aplicación", null, (_, _) => { Reveal(); Close(); });
        tray = new NotifyIcon { Icon = appIcon, Text = "Vigilancia Canela", ContextMenuStrip = menu, Visible = true };
        tray.DoubleClick += (_, _) => Reveal();
        hide.Click += (_, _) => HideToTray();
        reload.Click += (_, _) => Reload();
        settings.Click += (_, _) => menu.Show(settings, new Point(0, settings.Height));
        startup.Click += (_, _) => ToggleStartup();
        keepAwake.Click += (_, _) => ToggleAwake();
        ReadPreferences();
        timer.Tick += async (_, _) => await CheckState();
        Shown += async (_, _) => { await InitializeView(); if (!closing) timer.Start(); };
        FormClosing += ConfirmClose;
        FormClosed += (_, _) =>
        {
            closing = true; timer.Stop(); ReleaseSleep();
            tray.Visible = false; tray.Dispose(); view?.Dispose(); appIcon.Dispose(); timer.Dispose(); menu.Dispose();
        };
    }
    private void ReadPreferences()
    {
        try
        {
            using var run = Registry.CurrentUser.OpenSubKey(RunKey);
            startup.Checked = string.Equals(run?.GetValue(RunName) as string, StartupCommand(), StringComparison.OrdinalIgnoreCase);
            using var key = Registry.CurrentUser.OpenSubKey(SettingsKey);
            keepAwake.Checked = key?.GetValue("KeepAwake") is int n && n == 1;
        }
        catch { status.Text = "No se pudieron consultar las opciones de Windows."; }
    }
    private static string StartupCommand() => "\"" + Application.ExecutablePath + "\"";
    private void ToggleStartup()
    {
        try
        {
            using var run = Registry.CurrentUser.CreateSubKey(RunKey);
            if (startup.Checked) run.DeleteValue(RunName, false);
            else run.SetValue(RunName, StartupCommand(), RegistryValueKind.String);
            startup.Checked = !startup.Checked;
        }
        catch { MessageBox.Show(this, "Windows no permitió modificar el inicio automático.", Text); }
    }
    private void ToggleAwake()
    {
        try
        {
            using var key = Registry.CurrentUser.CreateSubKey(SettingsKey);
            key.SetValue("KeepAwake", keepAwake.Checked ? 0 : 1, RegistryValueKind.DWord);
            keepAwake.Checked = !keepAwake.Checked; ApplySleep();
        }
        catch { MessageBox.Show(this, "No se pudo guardar la preferencia de suspensión.", Text); }
    }
    private void ApplySleep()
    {
        if (!DesktopPolicy.PreventSleep(keepAwake.Checked, stationActive) || !DesktopPolicy.FreshState(lastConfirmedState, Environment.TickCount64)) { ReleaseSleep(); return; }
        if (sleepHeld) return;
        sleepHeld = SetThreadExecutionState(Continuous | SystemRequired) != 0;
        if (!sleepHeld) status.Text += " · Windows no aceptó la solicitud de energía";
    }
    private void ReleaseSleep()
    {
        if (sleepHeld && SetThreadExecutionState(Continuous) != 0) sleepHeld = false;
    }
    private async Task InitializeView()
    {
        if (closing || initializing) return;
        initializing = true; recreate = false; retryAfter = DateTime.MaxValue;
        view?.Dispose(); host.Controls.Clear(); view = new WebView2 { Dock = DockStyle.Fill };
        host.Controls.Add(view); var current = view;
        try
        {
            var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "VigilanciaCanela", "WebView2");
            Directory.CreateDirectory(folder);
            var environment = await CoreWebView2Environment.CreateAsync(null, folder);
            if (closing || current.IsDisposed) return;
            await current.EnsureCoreWebView2Async(environment);
            if (closing || current.IsDisposed) return;
            var core = current.CoreWebView2;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsWebMessageEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.NavigationStarting += (_, e) => { if (!DesktopPolicy.Trusted(e.Uri)) e.Cancel = true; };
            core.FrameNavigationStarting += (_, e) => { if (!DesktopPolicy.Trusted(e.Uri)) e.Cancel = true; };
            core.NewWindowRequested += (_, e) => { e.Handled = true; };
            core.DownloadStarting += (_, e) => { e.Cancel = true; };
            core.PermissionRequested += (_, e) =>
            {
                if (!DesktopPolicy.Trusted(e.Uri) || e.PermissionKind is not (CoreWebView2PermissionKind.Camera or CoreWebView2PermissionKind.Microphone))
                { e.State = CoreWebView2PermissionState.Deny; return; }
                Reveal();
                string resource = e.PermissionKind == CoreWebView2PermissionKind.Camera ? "cámara" : "micrófono";
                e.State = MessageBox.Show(this, "¿Permitir que Vigilancia Canela utilice tu " + resource + "? La captura se rige por el modo cámara y sus permisos locales.", Text, MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes
                    ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
            };
            core.NavigationCompleted += (_, e) =>
            {
                if (e.IsSuccess) retryAfter = DateTime.MaxValue;
                else if (e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
                { status.Text = "No se pudo abrir el servicio · se reintentará"; retryAfter = DateTime.UtcNow.AddSeconds(30); }
            };
            core.ProcessFailed += (_, e) =>
            {
                if (e.ProcessFailedKind is CoreWebView2ProcessFailedKind.BrowserProcessExited or CoreWebView2ProcessFailedKind.RenderProcessExited or CoreWebView2ProcessFailedKind.RenderProcessUnresponsive)
                { recreate = true; retryAfter = DateTime.UtcNow.AddSeconds(15); status.Text = "Recuperando el motor de la aplicación…"; }
            };
            core.Navigate(DesktopPolicy.AppUrl);
        }
        catch (Exception)
        {
            status.Text = "No se pudo iniciar WebView2. Instala o repara Microsoft Edge WebView2 Runtime.";
            recreate = true; retryAfter = DateTime.UtcNow.AddSeconds(60);
        }
        finally { initializing = false; }
    }
    private void Reload()
    {
        if (closing || initializing) return;
        if (view?.CoreWebView2 is not null && !recreate)
        { retryAfter = DateTime.MaxValue; view.CoreWebView2.Navigate(DesktopPolicy.AppUrl); }
        else _ = InitializeView();
    }
    private async Task CheckState()
    {
        if (closing) return;
        if (!DesktopPolicy.FreshState(lastConfirmedState, Environment.TickCount64)) { stationActive = false; ReleaseSleep(); }
        if (ticking || initializing) return;
        ticking = true;
        try
        {
            if (DateTime.UtcNow >= retryAfter)
            {
                if (recreate) await InitializeView(); else Reload();
                return;
            }
            if (view?.CoreWebView2 is not { } core || !DesktopPolicy.Trusted(core.Source)) return;
            // Read only the visible local mode indicator, not credentials or camera data.
            var result = await core.ExecuteScriptAsync("Boolean((document.body?.dataset.page==='camera' && document.querySelector('#camera-state')) || (document.querySelector('#offline-stop') && !document.querySelector('#offline-stop').hidden))").WaitAsync(TimeSpan.FromSeconds(4));
            if (closing || recreate || view?.CoreWebView2 != core || !DesktopPolicy.Trusted(core.Source)) return;
            if (result is not ("true" or "false")) return;
            lastConfirmedState = Environment.TickCount64;
            stationActive = DesktopPolicy.StationActive(result);
            status.Text = stationActive ? "Modo cámara guardado · consulta la disponibilidad en la aplicación" : "Modo cámara no activo";
            tray.Text = stationActive ? "Canela · modo cámara guardado" : "Canela · modo cámara no activo";
            ApplySleep();
        }
        catch { if (!closing) status.Text = "No se pudo consultar el estado local."; }
        finally { ticking = false; }
    }
    private void HideToTray()
    {
        if (MessageBox.Show(this, "La aplicación seguirá abierta. Si está en modo cámara, puede continuar capturando medios autorizados. Puedes volver desde la bandeja. ¿Minimizar?", Text, MessageBoxButtons.YesNo, MessageBoxIcon.Information) != DialogResult.Yes) return;
        Hide();
        tray.ShowBalloonTip(3000, "Vigilancia Canela", "Sigue abierta en la bandeja del sistema.", ToolTipIcon.Info);
    }
    private void Reveal()
    {
        Show(); WindowState = FormWindowState.Normal; Activate();
    }
    private void ConfirmClose(object? sender, FormClosingEventArgs e)
    {
        if (e.CloseReason == CloseReason.UserClosing &&
            MessageBox.Show(this, "Al salir se detiene el monitoreo de esta computadora. El modo cámara guardado se recuperará al abrir de nuevo si su autorización sigue vigente. ¿Salir?", Text, MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes)
        { e.Cancel = true; return; }
        closing = true; ReleaseSleep();
    }
}
