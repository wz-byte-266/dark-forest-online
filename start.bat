@echo off
setlocal
cd /d "%~dp0" || exit /b 1
chcp 65001 >nul
echo ==========================================
echo   代号：黑暗森林 - 一键启动脚本
echo ==========================================

set "installServer="
if not exist "server\node_modules\tsx\package.json" set "installServer=1"
if not exist "server\node_modules\fflate\package.json" set "installServer=1"
if defined installServer (
  echo [1/3] 正在安装服务端依赖...
  cd server
  call npm.cmd install || goto :failed
  cd ..
)

if not exist "client\node_modules" (
  echo [2/3] 正在安装前端依赖...
  cd client
  call npm.cmd install || goto :failed
  cd ..
)

echo [3/3] 正在构建前端并启动服务...
cd client
call npm.cmd run build || goto :failed
cd ..

echo.
echo 正在启动游戏室...
echo 主持人默认密码: darkforest
echo 手机端请在横屏状态下访问同一局域网 IP:3000
echo.
node server/src/index.js
if errorlevel 1 goto :failed
pause
exit /b 0

:failed
echo 启动失败，请查看上方报错。
pause
exit /b 1
