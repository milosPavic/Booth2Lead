@echo off
setlocal
set "B2L_VISITOR_ONLY="
set "B2L_TEST="
cd /d "%~dp0"
title Booth2Lead local server
if not defined B2L_XAMPP if exist "D:\xampp\mysql\bin\mysqld.exe" if exist "D:\xampp\php\php.exe" set "B2L_XAMPP=D:\xampp"
if not defined B2L_XAMPP set "B2L_XAMPP=C:\xampp"
powershell.exe -NoProfile -File "%CD%\code\devp\local-db.ps1" main
if errorlevel 1 (
  echo Cannot open the Booth2Lead database.
  pause
  exit /b 1
)
set "php=%B2L_XAMPP%\php\php.exe"
set "address=http://127.0.0.1:8765/"
set "started=0"
curl.exe -sf --max-time 2 "%address%schema.json" | findstr /C:"Booth2Lead" >nul
if not errorlevel 1 goto ready
set "started=1"
start "" /b "%php%" -d upload_max_filesize=100M -d post_max_size=104M -S 127.0.0.1:8765 -t code "%CD%\code\devp\router.php"
for /L %%I in (1,1,8) do (
  curl.exe -sf --max-time 2 "%address%schema.json" | findstr /C:"Booth2Lead" >nul
  if not errorlevel 1 goto ready
  timeout /t 1 /nobreak >nul
)
echo Booth2Lead could not start. Check PHP and port 8765.
pause
exit /b 1
:ready
if /i "%~1"=="kiosk" goto kiosk
start "" "%address%"
goto keep
:kiosk
set "url=%address%app/#desktop"
set "chrome=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%chrome%" set "chrome=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%chrome%" set "chrome=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if exist "%chrome%" (start "" "%chrome%" --kiosk --no-first-run --user-data-dir="%LOCALAPPDATA%\Booth2Lead\Kiosk" "%url%") else (start "" "%url%")
:keep
if "%started%"=="0" exit /b 0
echo Keep this window open while using the local server. Close it to stop the server.
pause >nul
