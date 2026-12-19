// CheckExports.cs - safe, no-hardware validation.
// Loads proRFL.dll (32-bit) and resolves the exports the card helper will use.
// It does NOT call initializeUSB or touch the encoder, so it is safe to run anytime.
// Build:  csc /platform:x86 /nologo CheckExports.cs
// Run:    CheckExports.exe  <path-to-proRFL.dll>

using System;
using System.Runtime.InteropServices;

class CheckExports
{
    [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Ansi)]
    static extern IntPtr LoadLibrary(string name);

    [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Ansi)]
    static extern IntPtr GetProcAddress(IntPtr mod, string proc);

    static readonly string[] Needed = {
        "initializeUSB", "CloseUSB", "Buzzer", "ReadCard", "GuestCard",
        "CheckOutCard", "CardErase", "GetDLLVersion",
        "GetCardTypeByCardDataStr", "GetGuestLockNoByCardDataStr",
        "GetGuestETimeByCardDataStr", "GetOpenRecordByDataStr",
        "MasterCard", "FloorCard", "BuildingCard", "EmergencyCard",
        "ReadRecord", "a_hex", "hex_a"
    };

    static int Main(string[] args)
    {
        string dll = args.Length > 0 ? args[0] : "proRFL.dll";
        Console.WriteLine("Process bitness: " + (IntPtr.Size == 4 ? "32-bit (good)" : "64-bit (WRONG - must be x86)"));
        Console.WriteLine("Loading: " + dll);
        IntPtr h = LoadLibrary(dll);
        if (h == IntPtr.Zero)
        {
            Console.WriteLine("LoadLibrary FAILED, win32 error " + Marshal.GetLastWin32Error());
            Console.WriteLine("(A 193 here usually means a bitness mismatch.)");
            return 1;
        }
        Console.WriteLine("Loaded OK.\nExport resolution:");
        int missing = 0;
        foreach (var name in Needed)
        {
            IntPtr p = GetProcAddress(h, name);
            Console.WriteLine("  " + (p != IntPtr.Zero ? "[ok]   " : "[MISS] ") + name);
            if (p == IntPtr.Zero) missing++;
        }
        Console.WriteLine(missing == 0 ? "\nAll exports resolved." : "\n" + missing + " missing - DLL version may differ.");
        return 0;
    }
}
