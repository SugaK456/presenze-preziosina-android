using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Preziosina
{
    /// <summary>
    /// Finestra dell'area staff. Le schermate sono quelle del sito, quindi si aggiornano da sole a ogni deploy.
    /// Il motore è WebView2 (Edge), che Windows tiene aggiornato.
    /// </summary>
    static class Program
    {
        const string Nome = "PresenzePreziosina";

        [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
        [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
        [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);

        [STAThread]
        static void Main()
        {
            using (var unico = new Mutex(true, "Local\\" + Nome, out var primo))
            {
                if (!primo) { MostraAperta(); return; }
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new Finestra());
                GC.KeepAlive(unico);
            }
        }

        static void MostraAperta()
        {
            var io = Process.GetCurrentProcess();
            foreach (var p in Process.GetProcessesByName(io.ProcessName))
                if (p.Id != io.Id && p.MainWindowHandle != IntPtr.Zero)
                {
                    if (IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle, 9);
                    SetForegroundWindow(p.MainWindowHandle);
                }
        }
    }

    class Finestra : Form
    {
        const string Host = "presenze-preziosina.web.app";
        const string Indirizzo = "https://" + Host + "/#staff";
        static readonly Color Scuro = Color.FromArgb(0x0D, 0x3A, 0x2B);

        readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Scuro };
        readonly TableLayoutPanel avviso = new TableLayoutPanel { Dock = DockStyle.Fill, Visible = false, BackColor = Scuro, ColumnCount = 1, RowCount = 4 };
        readonly Label testo = new Label { AutoSize = true, Anchor = AnchorStyles.None, ForeColor = Color.White, Font = new Font("Segoe UI", 15f), TextAlign = ContentAlignment.MiddleCenter, MaximumSize = new Size(900, 0) };
        readonly Button riprova = new Button { Text = "Riprova", AutoSize = true, Anchor = AnchorStyles.None, Padding = new Padding(24, 8, 24, 8), Margin = new Padding(0, 24, 0, 0), FlatStyle = FlatStyle.Flat, BackColor = Color.White, ForeColor = Scuro, Font = new Font("Segoe UI", 13f, FontStyle.Bold) };

        public Finestra()
        {
            Text = "Presenze Preziosina";
            using (var s = typeof(Finestra).Assembly.GetManifestResourceStream("presenze.ico")) Icon = new Icon(s);
            BackColor = Scuro;
            MinimumSize = new Size(420, 560);
            ClientSize = new Size(1180, 780);
            StartPosition = FormStartPosition.CenterScreen;
            WindowState = FormWindowState.Maximized;
            avviso.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
            avviso.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            avviso.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            avviso.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
            avviso.Controls.Add(testo, 0, 1);
            avviso.Controls.Add(riprova, 0, 2);
            Controls.Add(web);
            Controls.Add(avviso);
            riprova.Click += (s, e) => { if (web.CoreWebView2 == null) Avvia(); else { avviso.Visible = false; web.Visible = true; web.CoreWebView2.Navigate(Indirizzo); } };
            Load += (s, e) => Avvia();
        }

        void Mostra(string t) { testo.Text = t; web.Visible = false; avviso.Visible = true; avviso.BringToFront(); }

        async void Avvia()
        {
            try
            {
                avviso.Visible = false; web.Visible = true;
                var dati = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "PresenzePreziosina", "dati");
                await web.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, dati, new CoreWebView2EnvironmentOptions(null, "it-IT")));
            }
            catch (WebView2RuntimeNotFoundException)
            {
                Mostra("Manca un componente di Windows (Microsoft Edge WebView2).\nInstalla di nuovo Presenze Preziosina, poi premi Riprova.");
                return;
            }
            catch (Exception x) { Mostra("Non riesco ad avviare l'app.\n" + x.Message); return; }

            var c = web.CoreWebView2;
            c.Settings.AreDevToolsEnabled = false;
            c.Settings.IsStatusBarEnabled = false;
            c.Settings.IsPasswordAutosaveEnabled = false;   // PC condivisi: la password non resta salvata
            c.Settings.IsGeneralAutofillEnabled = false;
            // Google non permette l'accesso dentro i programmi: qui si entra solo con nome utente e password.
            await c.AddScriptToExecuteOnDocumentCreatedAsync(
                "addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='#goo,#go,.ingresso.scuro a.tondo{display:none!important}';document.head.append(s)});");

            c.NavigationStarting += (s, e) => { if (!Nostro(e.Uri) && !e.Uri.StartsWith("about:")) { e.Cancel = true; ApriFuori(e.Uri); } };
            c.NewWindowRequested += (s, e) => { e.Handled = true; ApriFuori(e.Uri); };
            c.NavigationCompleted += (s, e) =>
            {
                if (!e.IsSuccess && e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
                    Mostra("Non riesco ad aprire il sito delle presenze.\nControlla la connessione a internet.");
            };
            c.ProcessFailed += (s, e) => BeginInvoke((Action)(() => { try { c.Reload(); } catch { Mostra("L'app si è bloccata. Chiudila e riaprila."); } }));
            c.Navigate(Indirizzo);
        }

        static bool Nostro(string u) => Uri.TryCreate(u, UriKind.Absolute, out var x) && x.Scheme == "https" && x.Host == Host;

        static void ApriFuori(string u)
        {
            if (!Uri.TryCreate(u, UriKind.Absolute, out var x) || (x.Scheme != "https" && x.Scheme != "tel")) return;
            try { Process.Start(new ProcessStartInfo(x.AbsoluteUri) { UseShellExecute = true }); } catch { }
        }
    }
}
