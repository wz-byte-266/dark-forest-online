Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  代号：黑暗森林 - 一键启动脚本" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

if (-not (Test-Path "server\node_modules\tsx\package.json") -or
    -not (Test-Path "server\node_modules\fflate\package.json")) {
  Write-Host "[1/3] 正在安装服务端依赖..." -ForegroundColor Yellow
  Push-Location server
  npm.cmd install
  Pop-Location
}

if (-not (Test-Path "client\node_modules")) {
  Write-Host "[2/3] 正在安装前端依赖..." -ForegroundColor Yellow
  Push-Location client
  npm.cmd install
  Pop-Location
}

Write-Host "[3/3] 正在构建前端..." -ForegroundColor Yellow
Push-Location client
npm.cmd run build
Pop-Location

Write-Host ""
Write-Host "正在启动游戏室..." -ForegroundColor Green
Write-Host "主持人默认密码: darkforest" -ForegroundColor Green
Write-Host ""
node server/src/index.js
