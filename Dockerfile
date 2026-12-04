FROM node:20-alpine

WORKDIR /app

# 安装服务端生产依赖
COPY server/package*.json ./server/
RUN cd server && npm ci --omit=dev

# 安装并构建前端
COPY client/package*.json ./client/
RUN cd client && npm ci
COPY client ./client
COPY pic ./pic
RUN cd client && npm run build

# 拷贝服务端源码
COPY server ./server

# Hugging Face Spaces 默认端口为 7860
ENV PORT=7860
EXPOSE 7860

CMD ["node", "server/src/index.js"]
