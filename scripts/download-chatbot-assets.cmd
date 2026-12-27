@echo off
setlocal
cd /d "%~dp0..\chatbot-source"

REM Aset frontend chat.openference.com yang berstatus 304 di HAR (body tidak terekam).
REM Jalankan sendiri lewat CMD bila perlu mengunduh ulang aset.

if not exist "extracted\assets" mkdir "extracted\assets"

set "UA=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36"

echo Mengunduh bundle utama aplikasi chat (~952 KB)...
curl.exe -L --fail --retry 2 -A "%UA%" -o "extracted\assets\index-Dk5BNlvq.js" "https://chat.openference.com/assets/index-Dk5BNlvq.js"
if errorlevel 1 goto :gagal

echo Mengunduh CSS utama...
curl.exe -L --fail --retry 2 -A "%UA%" -o "extracted\assets\index-DaKkbEPC.css" "https://chat.openference.com/assets/index-DaKkbEPC.css"
if errorlevel 1 goto :gagal

echo Mengunduh chunk react / vendor / markdown...
curl.exe -L --fail --retry 2 -A "%UA%" -o "extracted\assets\react-gdtj3-Kf.js" "https://chat.openference.com/assets/react-gdtj3-Kf.js"
if errorlevel 1 goto :gagal
curl.exe -L --fail --retry 2 -A "%UA%" -o "extracted\assets\vendor-BoU74B-g.js" "https://chat.openference.com/assets/vendor-BoU74B-g.js"
if errorlevel 1 goto :gagal
curl.exe -L --fail --retry 2 -A "%UA%" -o "extracted\assets\markdown-B0vh-Keb.js" "https://chat.openference.com/assets/markdown-B0vh-Keb.js"
if errorlevel 1 goto :gagal

echo Mengunduh font & favicon (opsional untuk tampilan lokal)...
curl.exe -L --fail --retry 2 -A "%UA%" -o "extracted\assets\inter-latin-wght-normal-Dx4kXJAl.woff2" "https://chat.openference.com/assets/inter-latin-wght-normal-Dx4kXJAl.woff2"
curl.exe -L --fail --retry 2 -A "%UA%" -o "extracted\assets\jetbrains-mono-latin-400-normal-V6pRDFza.woff2" "https://chat.openference.com/assets/jetbrains-mono-latin-400-normal-V6pRDFza.woff2"
curl.exe -L --fail --retry 2 -A "%UA%" -o "extracted\favicon.svg" "https://chat.openference.com/favicon.svg"

echo.
echo SELESAI. Daftar file:
dir /b "extracted\assets"
goto :eof

:gagal
echo GAGAL mengunduh salah satu aset. Cek koneksi atau buka URL di browser,
echo lalu simpan manual ke folder chatbot-source\extracted\assets dengan nama yang sama.
exit /b 1
