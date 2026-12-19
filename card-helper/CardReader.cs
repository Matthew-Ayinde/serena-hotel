// CardReader.cs - READ-ONLY encoder diagnostic. Safe: it never writes a card.
// Purpose: when the proUSB encoder is connected, confirm the device responds and
// learn the exact card-data format by reading real existing cards.
//
// Build:  csc /platform:x86 /nologo CardReader.cs
// Deploy: the .exe MUST sit in (or run from) the proUSBHotelCardSystem folder,
//         because proRFL.dll needs its sibling DLLs. Run:  CardReader.exe
//
// NOTE: The P/Invoke signatures below follow the unofficial online docs and are
// MARKED for confirmation on the first live read. If a call misbehaves we adjust
// the signature; reading cannot damage cards, locks, or the encoder.

using System;
using System.Text;
using System.Runtime.InteropServices;

class CardReader
{
    const CallingConvention CC = CallingConvention.StdCall; // proRFL is __stdcall

    [DllImport("proRFL.dll", CallingConvention = CC)]
    static extern int initializeUSB(byte d12);            // pass 1 for proUSB

    [DllImport("proRFL.dll", CallingConvention = CC)]
    static extern int CloseUSB();

    [DllImport("proRFL.dll", CallingConvention = CC)]
    static extern int Buzzer();

    [DllImport("proRFL.dll", CallingConvention = CC)]
    static extern int GetDLLVersion();                    // return shape TBC

    // ReadCard: reads the card on the encoder into an output hex string buffer.
    // Signature to confirm: int ReadCard(byte fUSB, StringBuilder cardHexStr)
    [DllImport("proRFL.dll", CallingConvention = CC, CharSet = CharSet.Ansi)]
    static extern int ReadCard(byte fUSB, StringBuilder cardHexStr);

    // Parsers that decode the card-data string (confirm arg shapes on first read)
    [DllImport("proRFL.dll", CallingConvention = CC, CharSet = CharSet.Ansi)]
    static extern int GetCardTypeByCardDataStr(string cardHexStr);

    [DllImport("proRFL.dll", CallingConvention = CC, CharSet = CharSet.Ansi)]
    static extern int GetGuestLockNoByCardDataStr(string cardHexStr, StringBuilder lockNo);

    [DllImport("proRFL.dll", CallingConvention = CC, CharSet = CharSet.Ansi)]
    static extern int GetGuestETimeByCardDataStr(string cardHexStr, StringBuilder eTime);

    static int Main()
    {
        Console.WriteLine("proUSB read-only diagnostic (no card will be written).");
        Console.WriteLine("Bitness: " + (IntPtr.Size == 4 ? "32-bit OK" : "64-bit WRONG"));

        int init = initializeUSB(1);
        Console.WriteLine("initializeUSB(1) -> " + init + (init == 0 ? "  (check: 0 may mean OK or fail - confirm)" : ""));
        try { Console.WriteLine("GetDLLVersion() -> " + GetDLLVersion()); } catch (Exception e) { Console.WriteLine("GetDLLVersion err: " + e.Message); }
        try { Console.WriteLine("Buzzer() -> " + Buzzer() + "  (listen for a beep to confirm the device is live)"); } catch (Exception e) { Console.WriteLine("Buzzer err: " + e.Message); }

        Console.WriteLine("\nPlace an EXISTING card on the encoder, then press Enter...");
        Console.ReadLine();

        var buf = new StringBuilder(512);
        int r = ReadCard(1, buf);
        string data = buf.ToString();
        Console.WriteLine("ReadCard -> ret=" + r);
        Console.WriteLine("raw card data string: [" + data + "]");

        if (!string.IsNullOrEmpty(data))
        {
            try { Console.WriteLine("CardType  = " + GetCardTypeByCardDataStr(data)); } catch (Exception e) { Console.WriteLine("type err: " + e.Message); }
            var lk = new StringBuilder(64);
            try { GetGuestLockNoByCardDataStr(data, lk); Console.WriteLine("LockNo    = [" + lk + "]"); } catch (Exception e) { Console.WriteLine("lockno err: " + e.Message); }
            var et = new StringBuilder(64);
            try { GetGuestETimeByCardDataStr(data, et); Console.WriteLine("ExpiryTime= [" + et + "]"); } catch (Exception e) { Console.WriteLine("etime err: " + e.Message); }
        }

        CloseUSB();
        Console.WriteLine("\nDone. Copy this output back so we can lock the card format.");
        return 0;
    }
}
