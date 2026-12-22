param([ValidateSet('main', 'test', 'start')][string]$Mode='main')
$ErrorActionPreference = 'Stop'
# This instance is local to this Windows profile. It never uses XAMPP's shared data directory.
$xampp = $env:B2L_XAMPP
if (!$xampp) {
    $xampp = if ((Test-Path -LiteralPath 'D:\xampp\mysql\bin\mysqld.exe') -and (Test-Path -LiteralPath 'D:\xampp\php\php.exe')) { 'D:\xampp' } else { 'C:\xampp' }
}
$mysqlBin = Join-Path $xampp 'mysql\bin'
$phpBin = Join-Path $xampp 'php\php.exe'
if (!(Test-Path -LiteralPath "$mysqlBin\mysqld.exe") -or !(Test-Path -LiteralPath $phpBin)) {
    throw 'Install XAMPP with PHP and MariaDB or set B2L_XAMPP to its folder.'
}
$port = 3317
$homeDir = Join-Path $env:LOCALAPPDATA 'Booth2Lead\Database3317'
$database = Join-Path $homeDir 'server'
$keyFile = Join-Path $homeDir 'admin.xml'
function Test-BoothDatabasePort {
    $tcp = New-Object Net.Sockets.TcpClient
    try {
        $result=$tcp.BeginConnect('127.0.0.1',$port,$null,$null)
        if (-not $result.AsyncWaitHandle.WaitOne(250)) {return $false}
        $tcp.EndConnect($result)
        return $true
    } catch {return $false} finally {$tcp.Dispose()}
}
if (!(Test-Path -LiteralPath $keyFile)) {
    if ((Test-Path -LiteralPath $database) -or (Test-BoothDatabasePort)) {
        throw 'Database folder or port already in use. No existing installation was changed.'
    }
    New-Item -ItemType Directory -Path $homeDir -Force | Out-Null
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $rng.Dispose()
    $pw = [BitConverter]::ToString($bytes).Replace('-','')
    $credential = New-Object Management.Automation.PSCredential('root',(ConvertTo-SecureString -String $pw -AsPlainText -Force))
    $credential | Export-Clixml -LiteralPath $keyFile
    & "$mysqlBin\mysql_install_db.exe" "--datadir=$database" "--port=$port" "--password=$pw" --silent
    if ($LASTEXITCODE) {throw 'Local database initialization failed.'}
}
if (!(Test-Path -LiteralPath "$database\mysql")) {throw 'Local database files are missing.'}
if (!(Test-BoothDatabasePort)) {
    $argsDb = @('--no-defaults', "--basedir=`"$(Split-Path -Parent $mysqlBin)`"", "--datadir=`"$database`"",
        '--bind-address=127.0.0.1', "--port=$port", '--skip-name-resolve', '--character-set-server=utf8mb4',
        '--collation-server=utf8mb4_bin', '--max-allowed-packet=64M','--local-infile=0',
        '--innodb-buffer-pool-size=64M','--log-error=booth2lead.err')
    $process=Start-Process -FilePath "$mysqlBin\mysqld.exe" -ArgumentList $argsDb -WorkingDirectory $database -WindowStyle Hidden -PassThru
    for ($i=0; $i -lt 80; $i++) {
        if (Test-BoothDatabasePort) {break}
        if ($process.HasExited) {throw 'Local MariaDB failed to start. See booth2lead.err in the local database directory.'}
        Start-Sleep -Milliseconds 200
    }
}
if (!(Test-BoothDatabasePort)) {throw 'MariaDB did not become ready.'}
$listener = Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort $port -State Listen
$server = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
if ($server.ExecutablePath -ne "$mysqlBin\mysqld.exe" -or !$server.CommandLine.Contains($database)) {
    throw 'Port 3317 belongs to a different database. Check the local server.'
}
if ($Mode -eq 'start') {return}
$credential = Import-Clixml -LiteralPath $keyFile
try {
    $env:B2L_LOCAL_ADMIN=$credential.GetNetworkCredential().Password
    & $phpBin "$PSScriptRoot\migrate.php" $Mode
    if ($LASTEXITCODE) {throw 'Database setup failed.'}
} finally {
    $env:B2L_LOCAL_ADMIN=$null
}
