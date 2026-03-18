# 1. 停止服务
lsof -ti:3000 | xargs kill -9

sleep 2
# 2. 清理并重建
rm -rf .next
pnpm build

# 3. 重启服务
pnpm start
