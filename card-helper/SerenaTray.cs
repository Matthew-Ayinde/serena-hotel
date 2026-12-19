using System;
using System.IO;
using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;

[assembly: System.Reflection.AssemblyVersion("4.0.0.0")]
class SerenaTray {
    const string title = "Serena Reader v4";
    static bool ChooseShortcut() {
        using(var picker = new OpenFileDialog()) {
            picker.Title = "Select the usual CardLock shortcut";
            picker.Filter = "Windows shortcuts (*.lnk)|*.lnk";
            picker.DereferenceLinks = false;
            picker.InitialDirectory = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            if(picker.ShowDialog()!=DialogResult.OK) return false;
            string dest = Path.Combine(dir,"CardLock.lnk");
            if(!String.Equals(picker.FileName,dest,StringComparison.OrdinalIgnoreCase))
                File.Copy(picker.FileName,dest,true);
            return true;
        }
    }
    const string site = "https://staging-serena-hotel.vercel.app";
    static string dir = Application.StartupPath;
    static string link = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup),"Serena Reader.lnk");
    static Process child;
    static NotifyIcon icon;
    static ToolStripItem state;
    static int failures;
    static DateTime started;

    static Process Launch(bool test) {
        string script = Path.Combine(dir,"usb-status.mjs");
        if (!File.Exists(script) || !File.Exists(Path.Combine(dir,"usb-probe.mjs")))
            throw new Exception("Extract all files together before starting Serena Reader.");
        foreach (string folder in Environment.GetEnvironmentVariable("PATH").Split(';')) {
            string path = folder.Trim().Trim('"');
            if (path.Length < 3 || path[1] != ':' || path[2] != '\\') continue;
            string node = Path.Combine(path,"node.exe");
            if (!File.Exists(node)) continue;
            return Process.Start(new ProcessStartInfo(node,"\""+script+"\" "+site+(test?" --test":"")) {
                WorkingDirectory=dir, UseShellExecute=false, CreateNoWindow=!test
            });
        }
        throw new Exception("Node.js was not found. Install Node.js 20+ and sign in again.");
    }

    static void Run() {
        started=DateTime.UtcNow;
        try {
            child=Launch(false);
            state.Text="Starting helper...";
        } catch(Exception e) {
            failures=3;
            state.Text="Stopped";
            MessageBox.Show(e.Message,"Serena Reader");
        }
    }

    static void Tick() {
        if (child==null) return;
        if (!child.HasExited) {
            state.Text="Helper running";
            if ((DateTime.UtcNow-started).TotalSeconds>60) failures=0;
            return;
        }
        child.Dispose();
        child=null;
        if (++failures<3) { Run(); return; }
        state.Text="Stopped - click Retry";
        icon.ShowBalloonTip(8000,"Serena Reader","Close the old reader window, then right-click this icon and choose Retry.",ToolTipIcon.Warning);
    }

    [STAThread]
    static int Main(string[] args) {
        try {
            if (args.Length==1 && args[0]=="--test") {
                using(Process p=Launch(true)) { p.WaitForExit(); return p.ExitCode; }
            }
            bool first;
            using(var mutex=new System.Threading.Mutex(true,@"Local\SerenaReaderTrayV3",out first)) {
                if (!first) { MessageBox.Show("Serena Reader is already in the notification area."); return 0; }
                Application.EnableVisualStyles();
                if (File.Exists(link)) {
                    dynamic existing = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
                    string target = existing.CreateShortcut(link).TargetPath;
                    if(!String.Equals(target,Application.ExecutablePath,StringComparison.OrdinalIgnoreCase))
                        throw new Exception("Remove the previous Serena Reader startup shortcut first. See V4-Setup.txt.");
                } else if (args.Length==0) {
                    if (MessageBox.Show("Start Serena Reader at each Windows sign-in for this user?\n\nAllow USB status and opening CardLock from "+site+"\n\nSelect your usual CardLock shortcut next. Keep this folder in place:\n"+dir,title,MessageBoxButtons.YesNo)!=DialogResult.Yes) return 0;
                    if(!ChooseShortcut()) return 0;
                    dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
                    dynamic shortcut=shell.CreateShortcut(link);
                    shortcut.TargetPath=Application.ExecutablePath;
                    shortcut.Arguments="--login";
                    shortcut.WorkingDirectory=dir;
                    shortcut.Save();
                }
                using(icon=new NotifyIcon())
                using(var menu=new ContextMenuStrip())
                using(var timer=new Timer()) {
                    icon.Icon=SystemIcons.Information;
                    icon.Text=title;
                    icon.ContextMenuStrip=menu;
                    state=menu.Items.Add("Starting helper...");
                    state.Enabled=false;
                    menu.Items.Add(site).Enabled=false;
                    menu.Items.Add("Choose CardLock shortcut...",null,delegate {
                        try { ChooseShortcut(); }
                        catch(Exception e) { MessageBox.Show(e.Message,title); }
                    });
                    menu.Items.Add("Retry",null,delegate { if(child==null){ failures=0; Run(); } });
                    menu.Items.Add("Disable startup and quit",null,delegate {
                        try {
                            if(File.Exists(link)) {
                                dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
                                dynamic shortcut=shell.CreateShortcut(link);
                                if(!String.Equals((string)shortcut.TargetPath,Application.ExecutablePath,StringComparison.OrdinalIgnoreCase))
                                    throw new Exception("Shortcut belongs to another copy. Check shell:startup.");
                                File.Delete(link);
                            }
                            Application.Exit();
                        } catch(Exception e) { MessageBox.Show(e.Message); }
                    });
                    menu.Items.Add("Quit until next sign-in",null,delegate { Application.Exit(); });
                    icon.Visible=true;
                    Run();
                    timer.Interval=4000;
                    timer.Tick+=delegate { Tick(); };
                    timer.Start();
                    if(args.Length==0 && child!=null) icon.ShowBalloonTip(5000,title,"Use Open CardLock in a checked-in folio to test the shortcut.",ToolTipIcon.Info);
                    Application.Run();
                }
            }
            return 0;
        } catch(Exception e) {
            if(args.Length==0 || args[0]!="--test") MessageBox.Show(e.Message,"Serena Reader");
            return 1;
        } finally {
            if(child!=null) {
                try { if(!child.HasExited) child.Kill(); } catch(InvalidOperationException) {}
                child.Dispose();
            }
        }
    }
}
