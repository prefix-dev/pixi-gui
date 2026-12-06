# Signs a single file with Azure Artifact Signing (formerly Trusted Signing).
#
# Used as `bundle.windows.signCommand` by scripts/build_installer.py, the Tauri bundler calls
# it for the app executable, the uninstaller and the installer itself.
#
# Requirements:
#   - The `ArtifactSigning` PowerShell module is installed
#   - A logged in Azure CLI (e.g. via `azure/login` in CI)
#   - AZURE_SIGNING_ENDPOINT, AZURE_SIGNING_ACCOUNT_NAME and AZURE_CERTIFICATE_PROFILE_NAME
param(
    [Parameter(Mandatory = $true)]
    [string]$File
)

$ErrorActionPreference = "Stop"

foreach ($name in "AZURE_SIGNING_ENDPOINT", "AZURE_SIGNING_ACCOUNT_NAME", "AZURE_CERTIFICATE_PROFILE_NAME") {
    if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name))) {
        throw "The environment variable '$name' is required for signing."
    }
}

Invoke-ArtifactSigning `
    -Endpoint $env:AZURE_SIGNING_ENDPOINT `
    -CodeSigningAccountName $env:AZURE_SIGNING_ACCOUNT_NAME `
    -CertificateProfileName $env:AZURE_CERTIFICATE_PROFILE_NAME `
    -Files $File `
    -FileDigest SHA256 `
    -TimestampRfc3161 "http://timestamp.acs.microsoft.com" `
    -TimestampDigest SHA256
