@echo off
rem Sets up First words in this folder. Safe to run again: it never touches memory\.
rem Options: /noshortcut  do not put a shortcut on the desktop
rem          /nopause     do not wait for a key at the end
setlocal
cd /d "%~dp0"
set "SHORTCUT=1"
set "PAUSE_END=1"
for %%A in (%*) do (
  if /i "%%~A"=="/noshortcut" set "SHORTCUT="
  if /i "%%~A"=="/nopause" set "PAUSE_END="
)

echo Installing First words...
set "CHECK=import sys; sys.exit(sys.version_info < (3, 9))"
set "PY="
py -3 -c "%CHECK%" >nul 2>&1 && set "PY=py -3"
if not defined PY python -c "%CHECK%" >nul 2>&1 && set "PY=python"
if not defined PY (
  echo.
  echo Python 3.9 or newer was not found.
  echo Get it from https://www.python.org/downloads/ and tick "Add python.exe to PATH",
  echo then run install.bat again.
  goto fail
)

if not exist ".venv\Scripts\python.exe" (
  echo Creating a private Python environment...
  %PY% -m venv .venv || goto fail
)
echo Installing numpy...
".venv\Scripts\python.exe" -m pip install --quiet --disable-pip-version-check -r requirements.txt || goto fail
".venv\Scripts\python.exe" -c "import brain, eyes" || goto fail

if defined SHORTCUT (
  powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'First words.lnk')); $s.TargetPath=(Join-Path (Get-Location).Path 'start.bat'); $s.WorkingDirectory=(Get-Location).Path; $s.Save()" && echo Added a "First words" shortcut to your desktop.
)

where ollama >nul 2>&1 || echo Optional: install Ollama and run "ollama pull gemma3:4b" to get teaching tips from Gemma.
echo.
echo Done. Start it with the desktop shortcut or start.bat.
if defined PAUSE_END pause
exit /b 0

:fail
echo.
echo The installation did not finish. See the message above.
if defined PAUSE_END pause
exit /b 1
