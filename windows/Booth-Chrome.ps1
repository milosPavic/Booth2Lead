# Windows PowerShell 5.1 or newer. Default action is read-only.
# Run on an exhibition machine with a separate standard Windows account.
[CmdletBinding()]
param(
    [ValidateSet('Plan','Apply','Restore','Start')][string]$Action='Plan',
    [string]$ShowUrl='http://127.0.0.1:8765/app/',
    [string]$KioskAccount='Booth2Lead'
)
$ErrorActionPreference='Stop'
$uri=[Uri]$ShowUrl
if (-not $uri.IsAbsoluteUri -or $uri.UserInfo -or $uri.Fragment -or $uri.AbsolutePath -ne '/app/' -or
    ($uri.Scheme -ne 'https' -and -not ($uri.IsLoopback -and $uri.Scheme -eq 'http')) -or
    $uri.Query) {
    throw 'Use the /app/ address on a dedicated visitor host with HTTPS (loopback allowed for testing).'
}
$origin=$uri.GetLeftPart([System.UriPartial]::Authority)
$root='HKCU:\Software\Policies\Google\Chrome'
$profile=Join-Path $env:LOCALAPPDATA 'Booth2Lead\Kiosk'
$state=Join-Path $env:LOCALAPPDATA 'Booth2Lead\chrome-applied.json'
$policy=[ordered]@{
    DeveloperToolsAvailability=2
    DownloadRestrictions=3
    PrintingEnabled=0
    PasswordManagerEnabled=0
    AutofillAddressEnabled=0
    AutofillCreditCardEnabled=0
    TranslateEnabled=0
    IncognitoModeAvailability=1
    BrowserGuestModeEnabled=0
    BrowserAddPersonEnabled=0
    DefaultPopupsSetting=2
    DefaultNotificationsSetting=2
    DefaultGeolocationSetting=2
    EnableMediaRouter=0
}
$entries=@(foreach($key in $policy.Keys){
    [pscustomobject]@{Path=$root;Name=$key;Value=$policy[$key];Type='DWord'}
})
$entries+=[pscustomobject]@{Path="$root\URLBlocklist";Name='1';Value='*';Type='String'}
$entries+=[pscustomobject]@{Path="$root\URLAllowlist";Name='1';Value="$origin/";Type='String'}
$entries+=[pscustomobject]@{Path="$root\ExtensionInstallBlocklist";Name='1';Value='*';Type='String'}
if($Action -eq 'Plan'){
    Write-Output "Plan only. Applies to Chrome for all profiles of Windows account $KioskAccount. No settings changed."
    $entries | Format-Table -AutoSize
    return
}
if ($env:USERNAME -ne $KioskAccount -or $KioskAccount -eq 'Administrator') {
    throw 'Use a dedicated standard kiosk account. Never use a personal or administrator account.'
}
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
$principal=[Security.Principal.WindowsPrincipal]::new($identity)
if($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){
    throw 'Do not run this tool elevated.'
}
if($Action -eq 'Restore'){
    if(-not (Test-Path -LiteralPath $state)){throw 'No local settings recorded.'}
    $saved=Get-Content -LiteralPath $state -Raw | ConvertFrom-Json
    foreach($item in $saved){
        $verified=$entries | Where-Object { $_.Path -eq $item.Path -and $_.Name -eq $item.Name }
        if(-not $verified){throw 'Unrecognized settings file.'}
        $now=Get-ItemPropertyValue -LiteralPath $item.Path -Name $item.Name -ErrorAction SilentlyContinue
        if($null -ne $now -and $now -eq $item.Value){
            Remove-ItemProperty -LiteralPath $item.Path -Name $item.Name
        }
    }
    Remove-Item -LiteralPath $state
    Write-Output 'Removed unchanged values added by this tool. Restart Chrome.'
    return
}
if($Action -eq 'Apply'){
    $response=Invoke-WebRequest -UseBasicParsing -Uri "$origin/app/api.php?op=ping" -MaximumRedirection 0 -TimeoutSec 15
    if($response.Headers['X-Booth2Lead-Visitor'] -ne '1' -or -not ($response.Content | ConvertFrom-Json).visitorOnly){
        throw 'Set B2L_VISITOR_ONLY=1 on a visitor-only host before applying kiosk policy.'
    }
    if(Test-Path -LiteralPath $state){throw 'Settings already recorded. Restore before switching host.'}
    foreach($entry in $entries){
        if(Test-Path -LiteralPath $entry.Path){
            $names=(Get-Item -LiteralPath $entry.Path).GetValueNames()
            if($names -contains $entry.Name -or ($entry.Path -ne $root -and $names.Count)){
                throw "Existing Chrome policy found for $($entry.Path) $($entry.Name). Manage it through IT."
            }
        }
    }
    New-Item -ItemType Directory -Path (Split-Path -Parent $state) -Force | Out-Null
    $entries | ConvertTo-Json | Set-Content -LiteralPath $state -Encoding UTF8
    foreach($entry in $entries){
        if(-not (Test-Path -LiteralPath $entry.Path)){New-Item -Path $entry.Path -Force | Out-Null}
        New-ItemProperty -LiteralPath $entry.Path -Name $entry.Name -PropertyType $entry.Type -Value $entry.Value | Out-Null
    }
    Write-Output 'Restart Chrome and check chrome://policy before public use. Configure Windows separately.'
    return
}
$chrome=@("$env:ProgramFiles\Google\Chrome\Application\chrome.exe","${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe","$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object {Test-Path -LiteralPath $_} | Select-Object -First 1
if(-not $chrome){throw 'Chrome not found.'}
if(-not (Test-Path -LiteralPath $state)){
    Write-Warning 'Verify managed browser policies before public use.'
}
& $chrome '--kiosk' '--no-first-run' '--no-default-browser-check' "--user-data-dir=$profile" ($uri.AbsoluteUri + '#desktop')
