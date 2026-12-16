#!/usr/bin/env bash
# ============================================================================
# Выпуск новой версии Chat Pro.
#
#   tools/release.sh 3.7
#
# Что делает:
#   1. поднимает версию в src/ChatPro.user.js и package.json
#   2. собирает ChatPro.user.js (минификация)
#   3. прогоняет проверки: синтаксис, сверка с исходником, kill switch
#   4. обновляет latestVersion и дату в control.json
#   5. коммитит и пушит сборку в текущую ветку
#   6. создаёт GitHub Release с тегом v<версия>
# ============================================================================
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION="${1:-}"
if [[ -z "$VERSION" ]]; then
  echo "Использование: tools/release.sh <версия>, например: tools/release.sh 3.7" >&2
  exit 1
fi
if ! [[ "$VERSION" =~ ^[0-9]+\.[0-9]+(\.[0-9]+)?$ ]]; then
  echo "Версия должна быть в формате 3.7 или 3.7.1" >&2
  exit 1
fi

echo "==> Версия $VERSION"
node -e '
  const fs = require("fs");
  const file = "src/ChatPro.user.js";
  let src = fs.readFileSync(file, "utf8");
  src = src.replace(/^\/\/\s*@version\s+.*$/m, "// @version      " + process.argv[1]);
  fs.writeFileSync(file, src);
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
  pkg.version = process.argv[1];
  fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
' "$VERSION"

echo "==> Сборка"
node build/build.mjs

echo "==> Проверки"
node --check ChatPro.user.js
node test/smoke.mjs ChatPro.user.js > /tmp/chatpro-smoke.json
grep -q '"thrown": null' /tmp/chatpro-smoke.json || { echo "Смоук-тест упал!" >&2; exit 1; }
node test/control-test.mjs > /tmp/chatpro-control.json || { echo "Тест управления упал!" >&2; exit 1; }
echo "    ок"

echo "==> control.json"
node -e '
  const fs = require("fs");
  const c = JSON.parse(fs.readFileSync("control.json", "utf8"));
  c.latestVersion = process.argv[1];
  c.updated = new Date().toISOString().slice(0, 10);
  fs.writeFileSync("control.json", JSON.stringify(c, null, 2) + "\n");
' "$VERSION"

echo "==> Коммит"
git add -A
git commit -m "release v$VERSION" || echo "    (нечего коммитить)"
git push

echo "==> Release"
gh release create "v$VERSION" \
  --title "Chat Pro $VERSION" \
  --notes "Версия $VERSION.

Установка: https://raw.githubusercontent.com/mynoplay-hue/lbschat/main/ChatPro.user.js
Зеркало: https://cdn.jsdelivr.net/gh/mynoplay-hue/lbschat@main/ChatPro.user.js" \
  --latest

echo "Готово"
