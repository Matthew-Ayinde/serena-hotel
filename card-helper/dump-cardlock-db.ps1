# dump-cardlock-db.ps1
# Dumps every table of a CardLock.mdb to CSV + a summary, read-only, on a copy.
# Run with 64-bit PowerShell (uses the 64-bit ACE OLEDB provider that is installed).
#
#   powershell -ExecutionPolicy Bypass -File dump-cardlock-db.ps1 -Mdb "C:\path\to\CardLock.mdb" -Out ".\db-dump"
#
param(
    [Parameter(Mandatory=$true)][string]$Mdb,
    [string]$Password = "pradlock",
    [string]$Out = ".\db-dump"
)
$ErrorActionPreference = "Stop"
if(-not (Test-Path $Mdb)){ throw "Not found: $Mdb" }
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$copy = Join-Path $Out "_working_copy.mdb"
Copy-Item $Mdb $copy -Force   # never touch the original

$cs = "Provider=Microsoft.ACE.OLEDB.12.0;Data Source=$copy;Jet OLEDB:Database Password=$Password;Mode=Read"
$c = New-Object System.Data.OleDb.OleDbConnection($cs)
$c.Open()

function Dump($sql){ $a=New-Object System.Data.OleDb.OleDbDataAdapter($sql,$c); $dt=New-Object System.Data.DataTable; [void]$a.Fill($dt); ,$dt }

$tables = $c.GetSchema("Tables") | Where-Object { $_.TABLE_TYPE -eq "TABLE" } | ForEach-Object { $_.TABLE_NAME }
$summary = @()
foreach($t in $tables){
    $dt = Dump "SELECT * FROM [$t]"
    $csv = Join-Path $Out ("$t.csv")
    $dt | Export-Csv -Path $csv -NoTypeInformation -Encoding UTF8
    $cols = ($dt.Columns | ForEach-Object ColumnName) -join ", "
    $summary += [PSCustomObject]@{ Table=$t; Rows=$dt.Rows.Count; Columns=$cols }
    Write-Host "dumped $t ($($dt.Rows.Count) rows)"
}
$summary | Format-Table -AutoSize | Out-String -Width 300 | Set-Content (Join-Path $Out "_SUMMARY.txt") -Encoding UTF8
$c.Close()
Remove-Item $copy -Force
Write-Host "`nDone. CSVs + _SUMMARY.txt in $Out"
