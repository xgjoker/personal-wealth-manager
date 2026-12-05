@echo off
setlocal
title Personal Wealth Manager
pushd "%~dp0" || goto :failure

where node.exe >nul 2>&1 || goto :missing_node
node.exe -e "const [major, minor] = process.versions.node.split('.').map(Number); process.exit(major > 22 || (major === 22 && minor >= 13) ? 0 : 1)" || goto :missing_node

if exist "dist\index.html" goto :start
if not exist "package.json" (
  echo The built application is missing. Extract the complete application folder and try again.
  goto :failure
)
if not exist "node_modules\.bin\vite.cmd" (
  echo Installing project dependencies...
  call npm.cmd ci || goto :failure
)
echo Building Personal Wealth Manager...
call npm.cmd run build || goto :failure

:start
echo Starting Personal Wealth Manager. Keep this window open while using the app.
node.exe "server\start.mjs" --open || goto :failure
popd
exit /b 0

:missing_node
echo Install Node.js 22.13 or later, then double-click this file again.

:failure
echo.
echo Personal Wealth Manager could not start. See the message above.
pause
exit /b 1
