#!/bin/sh
# Mac上でローカルサーバーを動かし、同じWi-FiのiPadから開けるようにする。
# 使い方：ターミナルで  sh serve.sh   （止めるときは Control + C）

cd "$(dirname "$0")" || exit 1
PORT="${1:-8000}"
IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null)"

echo ""
echo "iPadのSafariで、次のアドレスを開いてください："
echo "  http://${IP:-（MacのIPアドレス）}:${PORT}/"
echo "キー操作の記録を見るとき："
echo "  http://${IP:-（MacのIPアドレス）}:${PORT}/?debug=1"
echo ""
echo "止めるときは Control + C を押してください。"
echo ""

python3 devserver.py "$PORT"
