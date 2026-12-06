# 代号：黑暗森林（Dark Forest Online）

一款基于“黑暗森林”法则的**在线多人实时策略桌游 Web 应用**（支持 3~9 名玩家、1 名主持人及多名观众同时在线，适配 PC 端与移动端横屏）。

---

## 游戏简介

在宇宙的 9 个星系节点中，每位玩家开局都会获得一个**秘密母星坐标**与初始能量。玩家需要在隐藏自己坐标的同时，通过广播、建设与打击卡牌与其他文明展开博弈：

- **秘密坐标与防作弊**：所有玩家坐标与手牌均由服务端按角色权限过滤分发，客户端无法窥探他人秘密信息。
- **广播博弈**：向指定星系发送「合作」或「伪装」广播，处于接收范围内的文明可选择回应或隐藏（母星被直击且无监听基地时强制回应），通过猜疑链赚取或争夺能量。
- **延迟打击**：打出打击牌并指定目标星系后，服务端依据发射者真实母星到目标星系的最短路径计算飞行轮次，在若干回合后自动触发结算；场上仅剩 2 名玩家时可触发「威慑平衡」对峙。
- **建设与生存**：建造太阳能阵列、戴森球等设施产电，或部署掩体星环、量子幽灵、光速飞船抵御或逃离毁灭打击。
- **主持人上帝视角**：支持主持人（GM）控场、审批入房、调整能量/手牌与结算打击，并内置实时公共聊天与弹幕系统。

---

## 快速启动

### 本地一键运行（Windows）
双击或运行根目录脚本即可自动安装依赖、构建前端并启动服务（默认端口 `3000`）：

- PowerShell：`.\start.ps1`
- 批处理：`start.bat`

### 手动运行
```bash
# 安装依赖并构建前端
cd server && npm install
cd ../client && npm install && npm run build

# 启动服务
cd ../server && node src/index.js
```

### AI 玩家

在「主持人控制台 → AI 玩家」填写兼容 Chat Completions 的 API 基础地址、模型 ID 和密钥，点击「保存 API 配置」。房间配置保存在服务端内存中，服务重启后需重新设置。API 基础地址填到版本路径（例如 `https://api.example.com/v1`），服务端会拼接 `/chat/completions`。更换地址时需要重新填写密钥。房间自填地址支持可通过公网 IPv4 访问的 HTTPS 服务商域名。

服务端也可以用环境变量提供默认配置或指定本地及内网模型地址。PowerShell 示例如下。

```powershell
$env:AI_API_BASE_URL = 'https://your-provider.example/v1'
$env:AI_MODEL = 'your-model-id'
$env:AI_API_KEY = 'your-api-key'
.\start.ps1
```

免认证服务可以留空密钥。Docker 部署时，可以将这些环境变量传入容器。

等待开局时，主持人在「控制台 → AI 玩家」填写身份与性格并添加 Bot。每个房间可以添加一个 Bot，占用一个普通玩家座位。设定放在系统提示词开头，主持人可以在对局中修改。控制台会显示最近 50 次调用的模型文本、执行结果和错误。模型调用超时或返回无效动作时，Bot 会尝试当前阶段的默认动作。

### Docker 部署
根目录已提供 [Dockerfile](Dockerfile)，默认监听 `7860` 端口（可直接用于 Hugging Face Spaces 等容器平台）：
```bash
docker build -t dark-forest-online .
docker run -p 7860:7860 -v dark-forest-data:/app/server/data dark-forest-online
```

战绩、积分、已购装扮和当前装备保存在服务端的 `server/data/stats.json`。重建 Docker 容器时继续使用同一个数据卷即可保留这些记录。已有容器如果未挂载数据卷，请先把旧的 `stats.json` 复制到持久目录，再替换容器。

部署平台提供其他持久目录时，将环境变量 `STATS_FILE` 指向该目录下的 JSON 文件，例如 `/data/stats.json`。
