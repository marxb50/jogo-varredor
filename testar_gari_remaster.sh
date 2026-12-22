#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

PORT=$(python3 - <<'PY'
import socket
for port in range(8085, 8096):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind(("127.0.0.1", port))
            print(port)
            break
        except OSError:
            continue
else:
    print(8085)
PY
)

URL="http://127.0.0.1:${PORT}/index.html"
echo "=================================================="
echo "  Faxineiro Acrobático — Remaster (3D / 2.5D / 2D)"
echo "=================================================="
echo "  Seletor de Versões: ${URL}"
echo "=================================================="
echo "Pressione Ctrl+C ou feche esta janela para encerrar."

(sleep 1.2 && xdg-open "${URL}" >/dev/null 2>&1) &
exec python3 -m http.server "${PORT}" --bind 127.0.0.1
