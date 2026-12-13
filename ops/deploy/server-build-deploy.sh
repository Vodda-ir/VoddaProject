#!/usr/bin/env bash
# server-build-deploy.sh — ساخت و استقرار ودا روی خودِ سرور (بدون نیاز به docker لوکال)
#
# اجرا روی سرور (معمولاً از طریق deploy.sh prod صدا زده می‌شود):
#   REPO_GIT_URL='https://token@github.com/Vodda-ir/VoddaProject.git' \
#     bash server-build-deploy.sh --ref=<sha|branch> [--services=all|frontend|backend] [--inject-failure]
#
# چرخهٔ هر دیپلوی:
#   ۱) همگام‌سازی سورس روی ref مشخص  ۲) تگ‌گذاری ایمیج فعلی برای rollback
#   ۳) docker build با تگ :<sha> و :prod  ۴) compose up  ۵) health check
#   ۶) در صورت شکست → rollback خودکار به ایمیج قبلی → health مجدد
#
# خروجی ماشین‌خوان (خط آخر): DEPLOY_OK | ROLLED_BACK | DEPLOY_FAILED
set -uo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; BLUE='\033[0;34m'; YELLOW='\033[1;33m'; NC='\033[0m'
step() { echo -e "${GREEN}▶ $*${NC}"; }
info() { echo -e "${BLUE}  $*${NC}"; }
warn() { echo -e "${YELLOW}  ! $*${NC}"; }
fail() { echo -e "${RED}✗ $*${NC}"; }

BASE_DIR="${VODDA_BASE_DIR:-/www/wwwroot/vodda}"
REPO_DIR="${VODDA_REPO_DIR:-$BASE_DIR/build-src}"
COMPOSE_FILE="$BASE_DIR/docker-compose.deploy.yml"
ENV_FILE="$BASE_DIR/.env.production"
LOG_FILE="$BASE_DIR/deploy-log.csv"
FE_PORT="${FRONTEND_PORT:-3421}"
BE_PORT="${BACKEND_PORT:-3420}"

REF="" ; SERVICES="all" ; INJECT_FAILURE=0
TRANSPORT_READY=0   # دموی موقت اپ رهگیری واردات خودرو — ۱ یعنی ایمیجش ساخته شده
for arg in "$@"; do
  case "$arg" in
    --ref=*)          REF="${arg#--ref=}" ;;
    --services=*)     SERVICES="${arg#--services=}" ;;
    --inject-failure) INJECT_FAILURE=1 ;;
    *) echo "unknown arg: $arg" >&2; exit 2 ;;
  esac
done
[ -n "$REF" ] || { fail "--ref=<sha|branch> is required"; exit 2; }
[ -f "$COMPOSE_FILE" ] || { fail "compose file not found: $COMPOSE_FILE"; exit 2; }
[ -f "$ENV_FILE" ] || { fail "env file not found: $ENV_FILE"; exit 2; }

T0=$(date +%s)
log_result() {  # log_result <result>
  [ -f "$LOG_FILE" ] || echo "time,sha,services,result,elapsed_sec" > "$LOG_FILE"
  echo "$(date +%Y-%m-%dT%H:%M:%S%z),$SHORT_SHA,$SERVICES,$1,$(( $(date +%s) - T0 ))" >> "$LOG_FILE"
}

# ── ۱) همگام‌سازی سورس روی ref ──────────────────────────────
step "[1/6] Syncing source at $REF"
mkdir -p "$REPO_DIR"
if [ ! -d "$REPO_DIR/.git" ]; then
  url="${REPO_GIT_URL:-https://github.com/Vodda-ir/VoddaProject.git}"
  warn "no git repo at $REPO_DIR — cloning"
  tmp="$REPO_DIR.tmp.$$"
  git clone --filter=blob:none "$url" "$tmp" || { fail "clone failed"; echo "DEPLOY_FAILED"; exit 1; }
  rm -rf "$REPO_DIR" && mv "$tmp" "$REPO_DIR"
fi
# اگر توکن تازه از وورک‌فلو رسیده، ریموت را قبل از fetch به‌روز کن (توکن قدیمی منقضی می‌شود)
if [ -n "$REPO_GIT_URL" ]; then
  git -C "$REPO_DIR" remote set-url origin "$REPO_GIT_URL" 2>/dev/null || true
fi
git -C "$REPO_DIR" fetch --all --prune --quiet || { fail "git fetch failed"; echo "DEPLOY_FAILED"; exit 1; }
git -C "$REPO_DIR" checkout --force --quiet "$REF" || { fail "checkout $REF failed"; echo "DEPLOY_FAILED"; exit 1; }
git -C "$REPO_DIR" clean -fdq frontend backend transport
SHORT_SHA="$(git -C "$REPO_DIR" rev-parse --short HEAD)"
info "commit $SHORT_SHA — $(git -C "$REPO_DIR" log -1 --format='%s' | head -c 90)"

# تک‌منبع حقیقت: همگام‌سازی فایل compose از مخزن تا environmentهای جدید
# (مثل BOT_API_SECRET) قطعاً به کانتینرها برسد.
if [ -f "$REPO_DIR/docker-compose.deploy.yml" ]; then
  if ! cmp -s "$REPO_DIR/docker-compose.deploy.yml" "$COMPOSE_FILE"; then
    cp "$REPO_DIR/docker-compose.deploy.yml" "$COMPOSE_FILE"
    info "docker-compose.deploy.yml synced from repo (changed)"
  fi
fi

# ── ۲) تگ‌گذاری ایمیج فعلی برای rollback ────────────────────
step "[2/6] Tagging current images for rollback"
if [ "$INJECT_FAILURE" = "1" ]; then
  info "(--inject-failure) rollback-last از آخرین دیپلوی واقعی حفظ می‌شود"
else
  for svc in frontend backend; do
    if docker image inspect "vodda-$svc:prod" >/dev/null 2>&1; then
      docker tag "vodda-$svc:prod" "vodda-$svc:rollback-last" && info "vodda-$svc:prod → vodda-$svc:rollback-last"
    else
      warn "vodda-$svc:prod not found yet (first deploy?)"
    fi
  done
fi

# ── گارد دیسک: build روی ۱۷GB فضا نمرهد ─────────────────────
# (۱.۸.۳.۲) اصلاح گارد ۱.۸.۳.۱: prune --allِ همیشگی کش را کامل می‌زد و build سرد
# از سقف رانر عبور می‌کرد (run دوم cancelled شد). اکنون پاک‌سازی لایه‌ای:
#   همیشه: تگ‌های قدیمی :<sha> + ایمیج معلق + باندل تار قدیمی  (کش فعال حفظ می‌شود
#   تا build سریع بماند)  —  در صورت کمبود، ارتقا به builder prune --all تا سقف سخت
step "[2.5/6] Disk guard — stale sha tags + dangling prune (active cache kept for fast build)"
before_mb=$(df -Pm / | awk 'NR==2{print $4}')
docker image prune -f >/dev/null 2>&1 || true
# rmi بدون ‎-f‎: اگر تگ دیگری (مثل :prod/:rollback-last) روی همان ایمیج باشد فقط
# همان تگ برداشته می‌شود و اگر کانتینری در حال استفاده باشد خطا می‌دهد و رد می‌شود — ایمن
for img in $(docker images --format '{{.Repository}}:{{.Tag}}' \
             | grep -E '^vodda-(frontend|backend|monafaseh|monafaseh-migrator|bashar|bashar-migrator|transport):[0-9a-f]{7,40}$' || true); do
  docker rmi "$img" >/dev/null 2>&1 || true
done
rm -f "$BASE_DIR/vodda-docker-bundle.tar.gz" "$BASE_DIR/vodda-docker-bundle.tar.gz.uploading" >/dev/null 2>&1 || true
free_mb=$(df -Pm / | awk 'NR==2{print $4}')
# آستانهٔ تشدید: بیلد فرانت‌اند (Next standalone) پیک چند گیگابایت می‌خواهد؛
# زیر ۴.۵ گیگ کش بیلد کامل پاک می‌شود (بیلد سردتر ولی مطمئن) تا وسط بیلد
# «no space left on device» نگیریم (واقعهٔ ۱۴۰۴/۰۹/۱۹).
if [ "$free_mb" -lt 4608 ]; then
  warn "disk low after light prune (${free_mb}MB) — escalating to full build-cache prune (cold build, slower)"
  docker builder prune --all -f >/dev/null 2>&1 || true
  free_mb=$(df -Pm / | awk 'NR==2{print $4}')
fi
if [ "$free_mb" -lt 2048 ]; then
  fail "not enough disk for build even after full prune (${free_mb}MB < 2048MB). Free space manually first."
  echo "DEPLOY_FAILED"; exit 1
fi
info "disk free: ${before_mb}MB → ${free_mb}MB after prune"

# ── ۳) build ────────────────────────────────────────────────
build_one() {
  local name="$1" dir="$2" t0 t1
  t0=$(date +%s)
  DOCKER_BUILDKIT=1 docker build -q -t "vodda-$name:$SHORT_SHA" -t "vodda-$name:prod" \
    -f "$REPO_DIR/$dir/Dockerfile" "$REPO_DIR/$dir" >/dev/null || return 1
  t1=$(date +%s)
  info "built vodda-$name:$SHORT_SHA in $((t1 - t0))s"
}

# ── استقرار ربات بله (سرویس سبک — بدون build ایمیج) ─────────
# ops/bale-bot → /opt/vodda-bale-bot + restart کانتینر با حفظ env
BOT_DIR="/opt/vodda-bale-bot"
deploy_bot() {
  step "[bot/3] Syncing ops/bale-bot → $BOT_DIR (sha=$SHORT_SHA)"
  local src="$REPO_DIR/ops/bale-bot"
  [ -d "$src" ] || { fail "bot source not found: $src"; echo "DEPLOY_FAILED"; exit 1; }
  mkdir -p "$BOT_DIR"
  # توکن ربات از فایل انتقالی CI (فقط وقتی فایل فعلی خالی/ناموجود است)
  if [ -f "$BASE_DIR/bale-token.uploading" ]; then
    if [ ! -s "$BOT_DIR/token" ]; then
      install -m 600 "$BASE_DIR/bale-token.uploading" "$BOT_DIR/token" && info "bale token installed (600)"
    else
      info "bale token already present — keeping server copy"
    fi
    rm -f "$BASE_DIR/bale-token.uploading"
  fi
  # رمز بک‌اند از .env.production سرور (باید با BOT_API_SECRET بک‌اند یکی باشد)؛
  # اگر وجود نداشت، تولید و افزودن. بازسازی بک‌اند همیشه انجام می‌شود تا هر
  # تغییر پیکربندی ربات قطعاً اعمال شود (health-gated، حدود ۱۰ ثانیه).
  local backend_restart_needed=0
  if [ -f "$BASE_DIR/.env.production" ]; then
    if ! grep -qE '^BOT_API_SECRET=' "$BASE_DIR/.env.production"; then
      local new_secret
      new_secret="$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
      printf '\nBOT_API_SECRET=%s\n' "$new_secret" >> "$BASE_DIR/.env.production"
      chmod 600 "$BASE_DIR/.env.production" 2>/dev/null || true
      info "BOT_API_SECRET generated and appended to .env.production"
    fi
    if [ ! -s "$BOT_DIR/bot-secret" ]; then
      secret_val="$(grep -E '^BOT_API_SECRET=' "$BASE_DIR/.env.production" | head -1 | cut -d= -f2- | tr -d '"' | tr -d '\r')"
      if [ -n "$secret_val" ]; then
        install -m 600 /dev/null "$BOT_DIR/bot-secret" 2>/dev/null || touch "$BOT_DIR/bot-secret"
        printf '%s\n' "$secret_val" > "$BOT_DIR/bot-secret"
        chmod 600 "$BOT_DIR/bot-secret"
        info "bot-secret installed (600)"
      else
        warn "BOT_API_SECRET could not be extracted — account features stay disabled"
      fi
    fi
    backend_restart_needed=1
  fi
  # بکاپ نسخهٔ فعلی برای rollback
  local backup="$BOT_DIR/.backup-$SHORT_SHA"
  rm -rf "$backup" 2>/dev/null || true
  mkdir -p "$backup"
  for f in "$BOT_DIR"/*.mjs "$BOT_DIR"/calendar.json "$BOT_DIR"/occasions.json; do
    [ -f "$f" ] && cp "$f" "$backup/" || true
  done
  # همگام‌سازی کد و محتوا — token/bot-secret/state.json هرگز دست نمی‌خورند
  cp "$src"/*.mjs "$BOT_DIR/" || { fail "copy mjs failed"; echo "DEPLOY_FAILED"; exit 1; }
  [ -f "$src/calendar.json" ] && cp "$src/calendar.json" "$BOT_DIR/" || true
  [ -f "$src/occasions.json" ] && cp "$src/occasions.json" "$BOT_DIR/" || true
  # اعتبارسنجی نحوی داخل ایمیج node پیش از ری‌استارت
  if ! docker run --rm -v "$BOT_DIR:/app" -w /app node:22-alpine sh -c '
      for f in bot.mjs api.mjs ui.mjs router.mjs flows.mjs events.mjs digest.mjs calendar.mjs content.mjs; do
        node --check "/app/$f" || exit 1
      done'; then
    fail "bot syntax validation failed → restoring backup"
    cp "$backup"/*.mjs "$BOT_DIR/" 2>/dev/null || true
    echo "DEPLOY_FAILED"; exit 1
  fi
  info "bot files synced + syntax validated"
  # env فعلی کانتینر حفظ می‌شود (CHANNEL_CHAT_ID / ADMIN_CHAT_ID / …)
  local env_args=""
  if docker inspect vodda-bale-bot >/dev/null 2>&1; then
    while IFS= read -r kv; do
      case "$kv" in
        PATH=*|NODE_*|HOME=*|HOSTNAME=*|TOKEN_FILE=*|BOT_SECRET_FILE=*|STATE_FILE=*) continue ;;
        *) env_args="$env_args -e $kv" ;;
      esac
    done < <(docker inspect vodda-bale-bot --format '{{range .Config.Env}}{{println .}}{{end}}')
    docker stop vodda-bale-bot >/dev/null 2>&1 || true
    docker rm vodda-bale-bot >/dev/null 2>&1 || true
  fi
  docker run -d --name vodda-bale-bot --restart unless-stopped --network host \
    -v "$BOT_DIR:/app" -w /app -e TZ=Asia/Tehran $env_args node:22-alpine node bot.mjs >/dev/null \
    || { fail "bot container start failed → restoring backup"; cp "$backup"/*.mjs "$BOT_DIR/" 2>/dev/null || true; echo "DEPLOY_FAILED"; exit 1; }
  sleep 4
  if ! docker ps --format '{{.Names}}' | grep -q '^vodda-bale-bot$'; then
    fail "bot container not running → restoring backup"
    docker rm vodda-bale-bot >/dev/null 2>&1 || true
    cp "$backup"/*.mjs "$BOT_DIR/" 2>/dev/null || true
    docker run -d --name vodda-bale-bot --restart unless-stopped --network host \
      -v "$BOT_DIR:/app" -w /app -e TZ=Asia/Tehran $env_args node:22-alpine node bot.mjs >/dev/null 2>&1 || true
    echo "DEPLOY_FAILED"; exit 1
  fi
  # بررسی سلامت: getMe + backend (خروجی فقط در لاگ)
  info "container image: $(docker inspect vodda-bale-bot --format '{{.Config.Image}}' 2>/dev/null || echo '?')"
  if docker exec vodda-bale-bot node bot.mjs --check >/dev/null 2>&1; then
    info "bot health ✓ (getMe + backend)"
  else
    warn "bot health check not fully green — diagnostics:"
    echo "--- container status ---"
    docker ps -a --filter name=vodda-bale-bot --format '{{.Names}} {{.Status}}' || true
    echo "--- bot dir files (names only) ---"
    ls -1 "$BOT_DIR" 2>/dev/null | grep -v '^\.backup' || true
    echo "--- container logs (last 25) ---"
    docker logs vodda-bale-bot --tail 25 2>&1 || true
  fi
  # اگر BOT_API_SECRET تازه ساخته شده، بک‌اند باید آن را بخواند (بازسازی کوتاه — بار اول)
  if [ "$backend_restart_needed" = "1" ]; then
    step "[bot/4] Restarting backend to load BOT_API_SECRET"
    (cd "$BASE_DIR" && docker compose -f docker-compose.deploy.yml --env-file .env.production up -d --no-deps --pull never backend) \
      || warn "backend compose restart failed — restart manually"
    local be_ok=0
    for i in 1 2 3 4 5 6 7 8 9 10; do
      if curl -fsS -m 5 "http://127.0.0.1:$BE_PORT/health" 2>/dev/null | grep -q '"status":"ok"'; then
        info "backend healthy after restart (attempt $i)"
        be_ok=1
        break
      fi
      sleep 6
    done
    [ "$be_ok" = "1" ] || warn "backend health not green after restart — check docker logs vodda-backend"
    # ربات با رمز جدید دوباره چک می‌شود
    sleep 3
  fi
  # لاگ پایانی کانتینر ربات — همیشه، برای شفافیت کامل وضعیت polling
  echo "--- bale-bot container logs (last 15) ---"
  docker logs vodda-bale-bot --tail 15 2>&1 || true
  log_result ok
  step "✓ DONE — vodda-bale-bot on $SHORT_SHA"
  echo "DEPLOY_OK"
  exit 0
}

if [ "$SERVICES" = "bot" ]; then
  deploy_bot
fi

step "[3/6] Building images (services=$SERVICES, sha=$SHORT_SHA)"
case "$SERVICES" in
  all)
    build_one backend backend || { fail "build failed"; echo "DEPLOY_FAILED"; log_result failed; exit 1; }
    build_one frontend frontend || { fail "build failed"; echo "DEPLOY_FAILED"; log_result failed; exit 1; }
    # ── دموی موقت: اپ رهگیری واردات خودرو (transport) — بهترین‌تلاش ──
    # شکست بیلد دمو هرگز دیپلوی هستهٔ ودا را نمی‌شکند؛ فقط سرویس دمو skip می‌شود.
    # Base با الگوی mirror.gcr.io پیش‌کشیده می‌شود (محدودیت Docker Hub از ایران)
    docker image inspect node:24-slim >/dev/null 2>&1 || \
      { docker pull --platform linux/amd64 mirror.gcr.io/library/node:24-slim >/dev/null 2>&1 \
          && docker tag mirror.gcr.io/library/node:24-slim node:24-slim >/dev/null 2>&1; } || true
    if build_one transport transport; then
      TRANSPORT_READY=1
      info "transport demo image ready — will deploy on demo.vodda.ir"
    else
      warn "transport demo build failed — skipping demo service (core deploy continues)"
    fi ;;
  frontend) build_one frontend frontend || { fail "build failed"; echo "DEPLOY_FAILED"; log_result failed; exit 1; } ;;
  backend)  build_one backend  backend  || { fail "build failed"; echo "DEPLOY_FAILED"; log_result failed; exit 1; } ;;
  *) fail "bad --services=$SERVICES"; exit 2 ;;
esac

# ── ۴) compose up ───────────────────────────────────────────
compose_up() {
  local services="backend frontend"
  # دموی موقت: سرویس transport فقط وقتی بالا می‌آید که ایمیجش با موفقیت ساخته شده باشد
  [ "${TRANSPORT_READY:-0}" = "1" ] && services="$services transport"
  (cd "$BASE_DIR" && docker compose -f docker-compose.deploy.yml --env-file .env.production \
    up -d --pull never --wait $services)
}

# ── health helpers (سازگار با ایمیج‌های قدیمی‌تر) ─────────────
fe_health() {
  curl -fsS -m 5 "http://127.0.0.1:$FE_PORT/health" 2>/dev/null | grep -q '"status":"ok"' && return 0
  curl -fsS -m 5 -o /dev/null "http://127.0.0.1:$FE_PORT/" 2>/dev/null   # fallback ایمیج قدیمی
}
be_health() {
  local r
  r=$(curl -fsS -m 5 "http://127.0.0.1:$BE_PORT/health" 2>/dev/null) || return 1
  echo "$r" | grep -q '"status":"ok"' || return 1
  if echo "$r" | grep -q '"db":'; then
    echo "$r" | grep -Eq '"db":"(ok|unknown)"' || return 1
  fi
  return 0
}
wait_health() {  # wait_health <attempts>
  local n="$1" i
  for i in $(seq 1 "$n"); do
    if be_health && fe_health; then info "health ✓ (attempt $i)"; return 0; fi
    sleep 8
  done
  return 1
}

# do_rollback باید پیش از اولین فراخوان تعریف شود — در نسخهٔ قبلی بعد از
# «compose up» تعریف شده بود و در همان مسیر خطا «command not found» می‌داد
# یعنی رول‌بک خودکار عملاً هرگز اجرا نمی‌شد.
do_rollback() {
  fail "deployment failed → AUTO-ROLLBACK to previous image"
  local failed=0 svc
  for svc in frontend backend; do
    if docker image inspect "vodda-$svc:rollback-last" >/dev/null 2>&1; then
      docker tag "vodda-$svc:rollback-last" "vodda-$svc:prod" && info "vodda-$svc:rollback-last → vodda-$svc:prod" || failed=1
    fi
  done
  compose_up || failed=1
  return "$failed"
}

step "[4/6] Restarting containers (backend + frontend)"
compose_up || { fail "compose up failed"; do_rollback; exit 1; }

# ── ۴.۵) همگام‌سازی کانف nginx (افزودن پسوندهای media به لیست استاتیک) ──
# باگ واقعی: مچر پسوندهای بلاک app.vodda.ir فقط تصویر/فونت/اسکریپت را می‌شناسد
# و mp3/wav به بلاک `location /` می‌افتد که آدرس را به /app/... بازنویسی می‌کند؛
# نتیجه: به‌جای فایل صوتی، پوستهٔ HTML اپ برمی‌گشت (زنگ اعلان و صدای انتظار تلاوت
# عملاً هیچ‌وقت از app.vodda.ir لود نمی‌شدند). پچ هدفمند + nginx -t + reload با
# بازگردانی امن در صورت شکست تست — هرگز استقرار را نمی‌شکند.
step "[4.5/6] nginx conf sync (media extensions)"
NGINX_CONF="/etc/nginx/sites-available/vodda.conf"
if [ -f "$NGINX_CONF" ]; then
  cp -a "$NGINX_CONF" "${NGINX_CONF}.bak-$(date +%Y%m%d-%H%M%S)"
  PATCHED=$(python3 - "$NGINX_CONF" <<'PY'
import sys

path = sys.argv[1]
old_ext = "js|json|map|png|svg"                    # شکل فعلی مچر (قبل از پچ)
new_ext = "js|json|map|m4a|mp3|mp4|ogg|png|svg"
old_wav = "ttf|webmanifest"
new_wav = "ttf|wav|webmanifest"

text = open(path, encoding="utf-8").read()
changed = False
out_lines = []
for line in text.splitlines(keepends=True):
    # فقط خط‌های «location ~*» دست می‌خورند تا هیچ بلوک دیگری تحت تأثیر نباشد
    if "location ~*" in line and "mp3" not in line:
        if old_ext in line:
            line = line.replace(old_ext, new_ext)
            changed = True
        if old_wav in line:
            line = line.replace(old_wav, new_wav)
            changed = True
    out_lines.append(line)
if changed:
    open(path, "w", encoding="utf-8").write("".join(out_lines))
print("patched" if changed else "already-up-to-date")
PY
)
  if [ "$PATCHED" = "patched" ]; then
    if nginx -t >/tmp/nginx-test.log 2>&1; then
      systemctl reload nginx && info "nginx reloaded — media files on app domain now proxied to frontend"
    else
      warn "nginx -t failed — restoring backup"; cat /tmp/nginx-test.log
      LATEST_BAK=$(ls -1t "${NGINX_CONF}.bak-"* 2>/dev/null | head -1)
      if [ -n "$LATEST_BAK" ]; then
        cp -a "$LATEST_BAK" "$NGINX_CONF"
        nginx -t >/dev/null 2>&1 && systemctl reload nginx || true
      fi
    fi
  else
    info "nginx conf already up to date — no reload needed"
  fi
else
  info "no nginx conf at $NGINX_CONF — skip"
fi

# ── ۴.۵۵) دموی موقت: بلاک /import در کانف اصلی (app.vodda.ir/import) ──
# دیپلوی عادی قالب nginx را نصب نمی‌کند (فقط در init)، پس بلاک دمو با پچ هدفمند
# و افزودنی به کانف موجود سرور اضافه می‌شود — الگوی همان پچ ۴.۵: بکاپ + پچ +
# nginx -t + reload و بازگردانی امن در صورت شکست تست. هرگز استقرار را نمی‌شکند.
# حذف کامل دمو: revert کامیت دمو + این گام به‌طور خودکار دیگر بلاکی اضافه نمی‌کند.
step "[4.55/6] nginx conf sync (transport demo /import block)"
if [ -f "$NGINX_CONF" ]; then
  if grep -q "location \^~ /import/" "$NGINX_CONF"; then
    info "nginx conf already has /import block — no reload needed"
  else
    cp -a "$NGINX_CONF" "${NGINX_CONF}.bak-$(date +%Y%m%d-%H%M%S)"
    PATCHED=$(python3 - "$NGINX_CONF" <<'PY'
import re, sys

path = sys.argv[1]
text = open(path, encoding="utf-8").read()

# لنگر: بلاک uploads داخل سرور-بلاک app (تنها جایی که به vodda_frontend پروکسی می‌شود)
pattern = re.compile(
    r"(    location \^~ /uploads/ \{\n\s*proxy_pass http://vodda_frontend;\n    \}\n)"
)
m = pattern.search(text)
if not m:
    print("anchor-not-found")
    sys.exit(0)

block = """
    # ── دموی موقت: اپ «سامانه رهگیری واردات خودرو» زیر مسیر /import ──
    # حذف کامل دمو: این دو بلاک + سرویس transport در docker-compose.deploy.yml را بردارید.
    # نکتهٔ ایمنی: با ^~ فقط مسیر /import/ را می‌گیرد و از رگولارهای استاتیک پیشی می‌گیرد؛
    # /api/ و /app/ و بقیهٔ مسیرهای اپ ودا کاملاً دست‌نخورده می‌مانند.
    location = /import {
        return 308 /import/;
    }

    location ^~ /import/ {
        # اسلش پایانی یعنی پیشوند /import/ پیش از رسیدن به کانتینر strip می‌شود؛
        # هدرها (Host، X-Forwarded-*) از سطح server ارث می‌رسند.
        proxy_pass http://127.0.0.1:3425/;
    }
"""
open(path, "w", encoding="utf-8").write(text[: m.end(1)] + block + text[m.end(1):])
print("patched")
PY
)
    if [ "$PATCHED" = "patched" ]; then
      if nginx -t >/tmp/nginx-import-test.log 2>&1; then
        systemctl reload nginx && info "nginx reloaded — /import demo now live on app domain"
      else
        warn "nginx -t failed — restoring backup"; cat /tmp/nginx-import-test.log
        LATEST_BAK=$(ls -1t "${NGINX_CONF}.bak-"* 2>/dev/null | head -1)
        if [ -n "$LATEST_BAK" ]; then
          cp -a "$LATEST_BAK" "$NGINX_CONF"
          nginx -t >/dev/null 2>&1 && systemctl reload nginx || true
        fi
      fi
    else
      warn "nginx /import anchor not found — skipping demo block (core routing untouched)"
    fi
  fi
else
  info "no nginx conf at $NGINX_CONF — skip"
fi

# ── ۴.۶) دموی موقت: کانف nginx اپ رهگیری واردات خودرو (demo.vodda.ir) ──
# فایل مستقل transport.conf — حذف کامل دمو = حذف همین فایل + سرویس compose.
step "[4.6/6] transport demo nginx conf (demo.vodda.ir)"
if [ "${TRANSPORT_READY:-0}" = "1" ] && [ -f "$REPO_DIR/ops/nginx/transport.conf" ]; then
  TRANSPORT_CONF="/etc/nginx/sites-available/transport.conf"
  if [ -f "$TRANSPORT_CONF" ]; then cp -a "$TRANSPORT_CONF" "${TRANSPORT_CONF}.bak-$(date +%Y%m%d-%H%M%S)"; fi
  install -m 0644 "$REPO_DIR/ops/nginx/transport.conf" "$TRANSPORT_CONF"
  ln -sfn "$TRANSPORT_CONF" /etc/nginx/sites-enabled/transport.conf
  if nginx -t >/tmp/nginx-transport-test.log 2>&1; then
    systemctl reload nginx && info "transport demo conf installed (demo.vodda.ir → 127.0.0.1:3425)"
    sleep 2
    if curl -fsS -m 10 -H 'Host: demo.vodda.ir' http://127.0.0.1/api/health >/dev/null 2>&1; then
      info "transport origin health ✓ (Host: demo.vodda.ir → /api/health)"
    else
      warn "transport origin health not green yet (container warming up) — check docker logs vodda-transport"
    fi
  else
    warn "nginx -t failed for transport conf — removing it (core routing untouched)"; cat /tmp/nginx-transport-test.log
    rm -f /etc/nginx/sites-enabled/transport.conf
    nginx -t >/dev/null 2>&1 && systemctl reload nginx || true
  fi
else
  info "transport demo image not built — nginx conf skipped"
fi

# ── ۴.۷) بکاپ روزانه دیتابیس + همگام‌سازی خارج از سرور (آروان) ──
# نصب idempotent cron: هر روز ۰۳:۳۰ بکاپ تراکنش-سازگار با RETENTION_DAYS=14؛
# اگر ARVAN_S3_* در .env.production تنظیم باشد، ۰۴:۱۰ همان بکاپ‌ها به آروان
# Object Storage آپلود می‌شوند (بکاپ هرگز فقط روی خود سرور نماند).
# تا پیش از این گام، بکاپ فقط در runbook مستند بود و روی سرور واقعاً نصب نبود.
step "[4.7/6] DB backup cron (daily) + offsite sync (if configured)"
mkdir -p "$BASE_DIR/ops" "$BASE_DIR/backups"
install -m 0700 "$REPO_DIR/ops/mysql-backup.sh" "$BASE_DIR/ops/mysql-backup.sh"
if [ -f "$REPO_DIR/ops/mysql-offsite-sync.sh" ]; then
  install -m 0700 "$REPO_DIR/ops/mysql-offsite-sync.sh" "$BASE_DIR/ops/mysql-offsite-sync.sh"
fi
CRON_TMP=$(mktemp)
crontab -l 2>/dev/null | grep -v "vodda-db-backup" > "$CRON_TMP" || true
{
  echo "# vodda-db-backup (auto — server-build-deploy)"
  echo "30 3 * * * sh -c 'cd $BASE_DIR && set -a && . ./.env.production && set +a && RETENTION_DAYS=14 sh $BASE_DIR/ops/mysql-backup.sh >> $BASE_DIR/backups/backup.log 2>&1' # vodda-db-backup"
} >> "$CRON_TMP"
if grep -qE '^ARVAN_S3_ENDPOINT=' "$BASE_DIR/.env.production" 2>/dev/null \
  && grep -qE '^ARVAN_S3_ACCESS_KEY=' "$BASE_DIR/.env.production" 2>/dev/null; then
  echo "10 4 * * * sh -c 'cd $BASE_DIR && set -a && . ./.env.production && set +a && sh $BASE_DIR/ops/mysql-offsite-sync.sh >> $BASE_DIR/backups/offsite-sync.log 2>&1' # vodda-db-backup" >> "$CRON_TMP"
  crontab "$CRON_TMP" && info "backup cron installed (daily 03:30) + offsite sync to Arvan (daily 04:10)"
else
  crontab "$CRON_TMP" && info "backup cron installed (daily 03:30, local-only)"
  warn "ARVAN_S3_* missing in .env.production — offsite backup NOT active. Add keys per docs/production-runbook.md"
fi
rm -f "$CRON_TMP"

# ── ۵) health check با rollback خودکار ──────────────────────
step "[5/6] Health check (auto-rollback armed)"
if [ "$INJECT_FAILURE" = "1" ]; then
  info "(--inject-failure) simulating broken deploy → firing auto-rollback"
  if do_rollback && wait_health 10; then
    step "✓ rollback healthy — pipeline rollback path verified"
    echo "ROLLED_BACK"; log_result rolledback; exit 0
  fi
  fail "rollback itself failed — manual intervention needed"; echo "DEPLOY_FAILED"; log_result failed; exit 1
fi
if wait_health 10; then
  step "✓ containers healthy — deploy committed (sha=$SHORT_SHA)"
else
  if do_rollback && wait_health 10; then
    warn "deploy rolled back automatically; previous image is serving"
    echo "ROLLED_BACK"; log_result rolledback; exit 0
  fi
  fail "deploy AND rollback both failed — manual intervention needed"
  echo "DEPLOY_FAILED"; log_result failed; exit 1
fi

# ── ۶) تأیید عمومی + لاگ ────────────────────────────────────
step "[6/6] Public health verification"
for i in 1 2 3 4 5; do
  if curl -fsS -m 20 "https://api.vodda.ir/health" 2>/dev/null | grep -q '"status":"ok"' \
     && curl -fsS -m 20 -o /dev/null "https://vodda.ir/health" 2>/dev/null; then
    info "https://vodda.ir/health ✓  https://api.vodda.ir/health ✓"
    break
  fi
  [ "$i" = "5" ] && warn "public check through CDN not green yet (CDN cache?) — local health is ok"
  sleep 4
done
# ── پاک‌سازی پس از دیپلوی موفق (۱.۸.۳.۲) ────────────────────
# فقط کش dangling + ایمیج معلق + تگ‌های قدیمی :<sha> — کش فعال حفظ می‌شود تا
# build بعدی سریع بماند؛ در صورت کمبود دیسک، گارد ۲.۵/۶ دیپلوی بعدی ارتقا می‌دهد
step "[6.5/6] Cleaning stale sha tags and dangling cache to keep server disk healthy"
docker builder prune -f >/dev/null 2>&1 || true
docker image prune -f >/dev/null 2>&1 || true
for img in $(docker images --format '{{.Repository}}:{{.Tag}}' \
             | grep -E '^vodda-(frontend|backend|monafaseh|monafaseh-migrator|bashar|bashar-migrator|transport):[0-9a-f]{7,40}$' || true); do
  docker rmi "$img" >/dev/null 2>&1 || true
done

log_result ok
step "✓ DONE in $(( $(date +%s) - T0 ))s — vodda-frontend/backend:$SHORT_SHA"
echo "DEPLOY_OK"
