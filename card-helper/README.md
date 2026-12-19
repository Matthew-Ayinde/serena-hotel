# Serena card helper

Lets the Serena web app issue proUSB key cards from the front-desk Windows 10 laptop.
A browser can't load the encoder DLL, so a small **32-bit** local program does it:

```
Next.js web app (browser) --localhost HTTP--> card helper --> proRFL.dll --> USB encoder
```

The room → lock mapping lives in the web app's MongoDB, not here. The helper only drives the encoder.

## Status

| Item | State |
|------|-------|
| 32-bit build toolchain (`csc /platform:x86`) | confirmed working |
| `proRFL.dll` loads + all 19 needed exports resolve | confirmed (`CheckExports`) |
| Read-only card reader | built, awaiting encoder |
| DB extractor for the live `CardLock.mdb` | ready to run |
| Real room numbering / card format | **pending** real folder + one live card read |
| Write / issue-card path | not started (needs confirmed card format) |

## Deployment rule (important)

The helper `.exe` must run **from inside the `proUSBHotelCardSystem` folder** (or with that
folder on its DLL search path). `proRFL.dll` depends on its sibling DLLs — including the debug
runtimes `MFC42D.DLL` / `MSVCRTD.DLL` — and fails to load (win32 error 126) without them.

## Files

- `CheckExports.cs/.exe` — safe, no-hardware check that the DLL loads and exports resolve.
- `CardReader.cs/.exe` — **read-only** diagnostic. Run with the encoder connected and an
  existing card to learn the real card-data format. Never writes a card. P/Invoke signatures
  are marked for confirmation on the first live read.
- `dump-cardlock-db.ps1` — dumps every table of a real `CardLock.mdb` to CSV (read-only, on a
  copy). Run with 64-bit PowerShell:
  `powershell -ExecutionPolicy Bypass -File dump-cardlock-db.ps1 -Mdb "C:\Program Files (x86)\proUSBHotelCardSystem\CardLock.mdb" -Out .\db-dump`

## Known values (this hotel)

- CardLock DB password: `pradlock`  (app login is blank)
- `dlsCoID` (company ID): `$FF0000` — from `System.ini`
- Registration code (demo DB): `8D820242B37A1927` — confirm against the live DB

## Next

1. Get the **live** `proUSBHotelCardSystem` folder; run `dump-cardlock-db.ps1` → real room list + numbering, and likely the card format from issued-card tables.
2. Connect the encoder; run `CardReader.exe` on one real card → confirm card format + function signatures.
3. Build the issue-card path + the localhost HTTP service; one test card to a spare lock before go-live.
