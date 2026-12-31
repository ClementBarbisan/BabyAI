@echo off
rem Makes First words start by itself, without a window, when you log on to Windows.
rem Run it once to turn that on, and again to turn it off.
rem Options: /on or /off  choose instead of switching
rem          /nopause     do not wait for a key at the end
setlocal
cd /d "%~dp0"
set "PAUSE_END=1"
set "WANT="
for %%A in (%*) do (
  if /i "%%~A"=="/on" set "WANT=on"
  if /i "%%~A"=="/off" set "WANT=off"
  if /i "%%~A"=="/nopause" set "PAUSE_END="
)
set "LINK=$link=Join-Path ([Environment]::GetFolderPath('Startup')) 'First words.lnk'; $exe=Join-Path (Get-Location).Path '.venv\Scripts\pythonw.exe';"
if not defined WANT (
  set "WANT=on"
  powershell -NoProfile -Command "%LINK% if (Test-Path -LiteralPath $link) { exit 0 } else { exit 1 }" && set "WANT=off"
)
if "%WANT%"=="off" goto off

if not exist ".venv\Scripts\pythonw.exe" (
  echo Please run install.bat first.
  goto fail
)
rem pythonw is Python without a window. No --open, so no browser tab either.
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; %LINK% $s=(New-Object -ComObject WScript.Shell).CreateShortcut($link); $s.TargetPath=$exe; $s.Arguments='server.py'; $s.WorkingDirectory=(Get-Location).Path; $s.Save(); Start-Process -FilePath $exe -ArgumentList 'server.py'" || goto fail
echo First words now starts silently when you log on. It was also started just now.
echo Open it with the desktop shortcut or start.bat. Run autostart.bat again to turn this off.
if defined PAUSE_END pause
exit /b 0

:off
rem Only this folder's windowless copy is stopped, never one opened with start.bat.
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; %LINK% if (Test-Path -LiteralPath $link) { Remove-Item -LiteralPath $link }; Get-CimInstance Win32_Process -Filter \"Name='pythonw.exe'\" | Where-Object { $_.ExecutablePath -eq $exe } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }" || goto fail
echo First words no longer starts when you log on, and the silent copy was stopped.
if defined PAUSE_END pause
exit /b 0

:fail
echo.
echo That did not work. See the message above.
if defined PAUSE_END pause
exit /b 1
