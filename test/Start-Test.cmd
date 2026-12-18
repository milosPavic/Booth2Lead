@echo off
setlocal
cd /d "%~dp0.."
title Booth2Lead TEST
set "php=D:\xampp\php\php.exe"
if not exist "%php%" set "php=php.exe"
set "B2L_TEST=1"
set "B2L_SHOW="
set "B2L_PWA_URL="
set "B2L_PUBLIC_URL="
set "B2L_MAIL_FROM="
set "B2L_BADGE_KEY="
echo Booth2Lead TEST - http://127.0.0.1:8768/
echo Keep this window open while testing.
"%php%" -d disable_functions=mail,curl_init -d upload_max_filesize=100M -d post_max_size=104M -S 127.0.0.1:8768 -t code "%CD%\code\devp\router.php"
if errorlevel 1 pause
