# Run against a closed, authorized copy of CardLock.mdb with Windows PowerShell and Access Database Engine.
[CmdletBinding()]
param(
  [string]$Database = (Join-Path $PSScriptRoot '..\proUSBHotelCardSystem\CardLock.mdb'),
  [Security.SecureString]$DatabasePassword
)
$ErrorActionPreference = 'Stop'
if (!$DatabasePassword) { $DatabasePassword = Read-Host 'Access database password' -AsSecureString }
$source = (Resolve-Path -LiteralPath $Database).Path
if ([IO.Path]::GetFileName($source) -ne 'CardLock.mdb') { throw 'Select a copy of CardLock.mdb.' }
$temp = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString() + '.mdb')
$connection = $null
$reader = $null
$command = $null
$expected = @{}
foreach ($floor in 1..4) {
  $count = if ($floor -eq 4) { 4 } else { 10 }
  foreach ($unit in 1..$count) { $expected[[string]($floor * 100 + $unit)] = $floor }
}
$seen = @{}
$unexpected = 0
$wrongFloor = 0
$rows = 0
[IO.File]::Copy($source, $temp)
try {
  $options = New-Object System.Data.OleDb.OleDbConnectionStringBuilder
  $options.Provider = 'Microsoft.ACE.OLEDB.12.0'
  $options['Data Source'] = $temp.ToString()
  $options['Mode'] = 'Read'
  $options['Jet OLEDB:Database Password'] = [Net.NetworkCredential]::new('', $DatabasePassword).Password
  $connection = New-Object System.Data.OleDb.OleDbConnection($options.ConnectionString)
  $options.Clear()
  $connection.Open()
  $command = $connection.CreateCommand()
  $command.CommandText = 'SELECT [RoomNo], [FlrNo] FROM [RoomInfo]'
  $reader = $command.ExecuteReader()
  while ($reader.Read()) {
    $rows++
    $number = ([string]$reader['RoomNo']).Trim()
    if (!$expected.ContainsKey($number)) { $unexpected++; continue }
    $seen[$number]++
    if ([string]$reader['FlrNo'] -ne [string]$expected[$number]) { $wrongFloor++ }
  }
} finally {
  if ($reader) { $reader.Dispose() }
  if ($command) { $command.Dispose() }
  if ($connection) { $connection.Dispose() }
  [IO.File]::Delete($temp)
}
$missing = @($expected.Keys | Where-Object { !$seen.ContainsKey($_) } | Sort-Object)
[pscustomobject]@{
  RoomListMatches = ($rows -eq 34 -and $seen.Count -eq 34 -and $wrongFloor -eq 0)
  Rows = $rows
  Recognized = $seen.Count
  Unexpected = $unexpected
  DuplicateRows = $rows - $unexpected - $seen.Count
  WrongFloor = $wrongFloor
  MissingRooms = $missing -join ', '
}
