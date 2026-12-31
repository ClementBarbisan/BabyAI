@echo off
rem Sets up First words in this folder. Safe to run again: it never touches memory\.
rem Options: /noshortcut  do not put a shortcut on the desktop
rem          /nopause     ask nothing and do not wait for a key at the end
rem          /model       download the Gemma model without asking, if it is missing
setlocal
cd /d "%~dp0"
set "SHORTCUT=1"
set "PAUSE_END=1"
set "GET_MODEL="
for %%A in (%*) do (
  if /i "%%~A"=="/noshortcut" set "SHORTCUT="
  if /i "%%~A"=="/nopause" set "PAUSE_END="
  if /i "%%~A"=="/model" set "GET_MODEL=1"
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

call :gemma
echo.
echo Done. Start it with the desktop shortcut or start.bat.
echo To have it start silently when you log on, run autostart.bat.
if defined PAUSE_END pause
exit /b 0

rem Gemma only writes tips for the teacher, so nothing here can fail the install.
:gemma
set "MODEL=%GEMMA_MODEL%"
if not defined MODEL set "MODEL=gemma3:4b"
echo.
echo Looking for the optional Gemma model, %MODEL%...
set "OLLAMA="
where ollama >nul 2>&1 && set "OLLAMA=ollama"
if not defined OLLAMA if exist "%LOCALAPPDATA%\Programs\Ollama\ollama.exe" set "OLLAMA=%LOCALAPPDATA%\Programs\Ollama\ollama.exe"
if not defined OLLAMA (
  echo Ollama, the program that runs it, is not on this computer.
  echo For teaching tips, get it from https://ollama.com/download and run install.bat again.
  exit /b 0
)
call "%OLLAMA%" list >nul 2>&1
if errorlevel 1 (
  echo Ollama is installed but not answering, so the model could not be checked.
  echo Start Ollama and run install.bat again.
  exit /b 0
)
call "%OLLAMA%" show "%MODEL%" >nul 2>&1
if not errorlevel 1 (
  echo Found it: %MODEL% is already on this computer. Nothing to download.
  exit /b 0
)
echo %MODEL% is not on this computer yet.
if defined GET_MODEL goto pull
if not defined PAUSE_END goto later
choice /c YN /m "Download it now? This can be several GB (gemma3:4b is about 3.3 GB)"
if errorlevel 2 goto later
if not errorlevel 1 goto later
:pull
call "%OLLAMA%" pull "%MODEL%"
if not errorlevel 1 (
  echo %MODEL% is ready.
  exit /b 0
)
echo The download did not finish.
:later
echo The learner works without it. To add it later: ollama pull %MODEL%
exit /b 0

:fail
echo.
echo The installation did not finish. See the message above.
if defined PAUSE_END pause
exit /b 1
