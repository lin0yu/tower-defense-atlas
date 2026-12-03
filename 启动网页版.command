#!/bin/bash
# 灵脉大陆 · 塔防传说 —— 免安装网页版启动器
# 双击本文件即可在浏览器里试玩（会自动起一个本地服务器）。
cd "$(dirname "$0")" || exit 1

PORT=8899
while lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; do
  PORT=$((PORT + 1))
done

python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
PID=$!
sleep 1

open "http://127.0.0.1:$PORT/web/index.html"

echo ""
echo "  ✅ 网页版已启动：http://127.0.0.1:$PORT/web/index.html"
echo "  （关闭这个终端窗口即可停止本地服务器）"
echo ""
wait $PID
