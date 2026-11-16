# ---------------------------------------------------------------------------
# Installs (and repairs) the "MAI (mai0501)" desktop shortcut.
# Idempotent and path independent — works from any checkout of this project.
# Called automatically every time MAI starts; can also be run by hand:
#   powershell -NoProfile -ExecutionPolicy Bypass -File install_desktop_icon.ps1
# Never fails the app or an npm install over a shortcut problem.
# ---------------------------------------------------------------------------
$ErrorActionPreference = 'Stop'

$proj    = $PSScriptRoot
$vbs     = Join-Path $proj 'Launch_MAI.vbs'
$png     = Join-Path $proj 'assets\mai\animations\idle_right\frame_0.png'
$ico     = Join-Path $proj 'Launch_MAI.ico'
$wscript = Join-Path $env:SystemRoot 'System32\wscript.exe'

try {
  # Not a full checkout (or not Windows) -> nothing to do
  if (-not (Test-Path $vbs)) { exit 0 }

  $desktop  = [Environment]::GetFolderPath('Desktop')
  $lnkPath  = Join-Path $desktop 'MAI (mai0501).lnk'
  $vbsArgs = '"' + $vbs + '"'

  # Fast path: shortcut already points at THIS checkout -> leave it alone
  if (Test-Path $lnkPath) {
    $cur = (New-Object -ComObject WScript.Shell).CreateShortcut($lnkPath)
    if ($cur.TargetPath -ieq $wscript -and $cur.Arguments -ieq $vbsArgs) { exit 0 }
  }

  # Icon: reuse the committed .ico, rebuild it from the sprite if missing
  if (-not (Test-Path $ico) -and (Test-Path $png)) {
    $b = [IO.File]::ReadAllBytes($png)
    $w = ($b[16] -shl 24) -bor ($b[17] -shl 16) -bor ($b[18] -shl 8) -bor $b[19]
    $h = ($b[20] -shl 24) -bor ($b[21] -shl 16) -bor ($b[22] -shl 8) -bor $b[23]
    $ms = New-Object IO.MemoryStream
    $bw = New-Object IO.BinaryWriter($ms)
    $bw.Write([UInt16]0)                 # reserved
    $bw.Write([UInt16]1)                 # type: icon
    $bw.Write([UInt16]1)                 # image count
    $bw.Write([Byte]$(if ($w -ge 256) { 0 } else { $w }))
    $bw.Write([Byte]$(if ($h -ge 256) { 0 } else { $h }))
    $bw.Write([Byte]0)                   # colors
    $bw.Write([Byte]0)                   # reserved
    $bw.Write([UInt16]1)                 # planes
    $bw.Write([UInt16]32)                # bit count
    $bw.Write([UInt32]$b.Length)         # PNG data size
    $bw.Write([UInt32]22)                # offset (6 + 16)
    $bw.Write($b)
    [IO.File]::WriteAllBytes($ico, $ms.ToArray())
    $bw.Close()
  }

  $ws      = New-Object -ComObject WScript.Shell
  $lnk     = $ws.CreateShortcut($lnkPath)
  $lnk.TargetPath       = $wscript
  $lnk.Arguments        = $vbsArgs
  $lnk.WorkingDirectory = $proj
  $lnk.IconLocation     = $(if (Test-Path $ico) { "$ico,0" } else { "$wscript,0" })
  $lnk.Description      = 'MAI desktop cat - runs until you exit her from the tray'
  $lnk.Save()
  Write-Host "[MAI] Desktop shortcut installed: $lnkPath"
} catch {
  Write-Warning "[MAI] Desktop shortcut not installed: $($_.Exception.Message)"
  exit 0
}
