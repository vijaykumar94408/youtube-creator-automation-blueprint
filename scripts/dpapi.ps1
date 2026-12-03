<#
.SYNOPSIS
  Encrypt/decrypt a small secret file with Windows DPAPI (CurrentUser scope).
  Only the same Windows user on the same machine can decrypt it.

.DESCRIPTION
  -Mode protect   : reads UTF-8 text from stdin, writes the encrypted bytes to -Path.
  -Mode unprotect : reads -Path, writes the decrypted UTF-8 text to stdout.
  The secret never appears on the command line.
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet('protect', 'unprotect')][string]$Mode,
  [Parameter(Mandatory = $true)][string]$Path
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$entropy = [System.Text.Encoding]::UTF8.GetBytes('creator-publisher-v1')
$scope = [System.Security.Cryptography.DataProtectionScope]::CurrentUser

if ($Mode -eq 'protect') {
  $stdin = [Console]::OpenStandardInput()
  $reader = New-Object System.IO.StreamReader($stdin, (New-Object System.Text.UTF8Encoding($false)))
  $plain = [System.Text.Encoding]::UTF8.GetBytes($reader.ReadToEnd())
  $cipher = [System.Security.Cryptography.ProtectedData]::Protect($plain, $entropy, $scope)
  $dir = Split-Path -Parent $Path
  if ($dir) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  [System.IO.File]::WriteAllBytes($Path, $cipher)
} else {
  $cipher = [System.IO.File]::ReadAllBytes($Path)
  $plain = [System.Security.Cryptography.ProtectedData]::Unprotect($cipher, $entropy, $scope)
  $out = [Console]::OpenStandardOutput()
  $out.Write($plain, 0, $plain.Length)
  $out.Flush()
}
