# Stamp an already built release\win-unpacked tree with the identity the shipped
# app carries, then print the resulting version resource.
#
# The same code runs as an electron-builder hook during `npm run dist`
# (scripts/after-pack.js), so a normal build needs neither this script nor a
# second pass. It exists for re-stamping a tree that was built earlier.
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $root 'release\win-unpacked\Ledger Wallet.exe'
$icon = Join-Path $root 'build\icons\icon.ico'

if (-not (Test-Path $exe)) { throw "missing $exe" }

node (Join-Path $PSScriptRoot 'after-pack.js') $exe $icon

$info = (Get-Item $exe).VersionInfo
[pscustomobject]@{
  FileDescription  = $info.FileDescription
  ProductName      = $info.ProductName
  CompanyName      = $info.CompanyName
  FileVersion      = $info.FileVersion
  ProductVersion   = $info.ProductVersion
  Copyright        = $info.LegalCopyright
  InternalName     = $info.InternalName
  OriginalFilename = $info.OriginalFilename
} | Format-List
