# ==================== 依赖安装阶段 ====================
# node 22 + 全局装 pnpm，
# 不用 corepack —— corepack 首次运行要自己去 registry 拉 pnpm，网络抖动时失败信息很难读。
FROM node:22-alpine AS deps

# 国内 npm 源，构建时可用 --build-arg NPM_REGISTRY=... 覆盖
ARG NPM_REGISTRY=https://registry.npmmirror.com
# 构建期 V8 老生代堆上限（MB）。超限时是构建进程自己报
# "JavaScript heap out of memory" 退出，而不是把整机内存吃光被内核 OOM killer 干掉。
ARG BUILD_HEAP_MB=2048
ENV NODE_OPTIONS=--max-old-space-size=${BUILD_HEAP_MB}

# 钉住 pnpm 版本，与 package.json 的 packageManager(pnpm@10.20.0) 一致，保证安装行为可复现
RUN npm config set registry ${NPM_REGISTRY} \
    && npm install -g pnpm@10.20.0 --fetch-retries=5 --fetch-retry-maxtimeout=120000 --fetch-timeout=600000

WORKDIR /app

# 先 copy 依赖清单，利用镜像层缓存：依赖没变就不会重装
# pnpm-workspace.yaml 必须一起带上 —— ignoredBuiltDependencies 在里面，
# 少了它 pnpm 会去跑 sharp / unrs-resolver 的 postinstall，多出一次原生编译
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

RUN pnpm config set fetch-timeout 600000 && pnpm config set fetch-retries 5 \
    && pnpm install --frozen-lockfile

# ==================== 构建阶段 ====================
FROM node:22-alpine AS builder

ARG BUILD_HEAP_MB=2048
ENV NODE_OPTIONS=--max-old-space-size=${BUILD_HEAP_MB}

# ⚠️ 必须在**构建期**给，不能指望运行期 env：
# next.config.ts 的 rewrites() 在 next build 时就被求值并写进 .next/routes-manifest.json，
# 运行期再改 BACKEND_ORIGIN 不会重新求值 —— 现象是 /api/* 返回 500
# （rewrites 用的还是构建期默认值 127.0.0.1:3000，容器内没有这个监听）。
ARG BACKEND_ORIGIN=http://origo-travel-backend:3000
ENV BACKEND_ORIGIN=${BACKEND_ORIGIN}

RUN npm install -g pnpm@10.20.0 --fetch-retries=5 --fetch-timeout=600000

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# next build 是纯静态分析，不需要后端在线
RUN pnpm build

# ==================== 运行阶段 ====================
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production \
    PORT=5173 \
    HOSTNAME=0.0.0.0

# standalone 模式只需要运行时依赖，不需要 devDependencies
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# 不用 root 跑。注意日志/缓存目录要先给出属主，否则 Next 起来写缓存会 EACCES
RUN mkdir -p /app/.next/cache && chown -R node:node /app
USER node

EXPOSE 5173

# standalone 产物自带 server.js，直接用 node 跑
CMD ["node", "server.js"]
