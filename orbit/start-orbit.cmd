@echo off
rem Starts the Orbit helper (Spotify connection) and opens Orbit in your browser.
cd /d "%~dp0"
where py >nul 2>nul && (py -3 server.py %*) || (python server.py %*)
pause
