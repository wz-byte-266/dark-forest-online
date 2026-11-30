@echo off
chcp 65001 >nul
echo ==========================================
echo   代号：黑暗森林 - 一键启动脚本
echo ==========================================

if not exist "server\node_modules" (
  echo [1/3] 正在安装服务端依赖...
  cd server
  call npm.cmd install
  cd ..
)

if not exist "client\node_modules" (
  echo [2/3] 正在安装前端依赖...
  cd client
  call npm.cmd install
  cd ..
)

echo [3/3] 正在构建前端并启动服务...
cd client
call npm.cmd run build
cd ..

echo.
echo 服务即将启动在 http://localhost:3000
echo 主持人默认密码: darkforest
echo 手机端请在横屏状态下访问同一局域网 IP:3000
echo.
node server/src/index.js
pause
