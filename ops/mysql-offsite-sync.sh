#!/usr/bin/env sh
# همگام‌سازی بکاپ‌های MySQL با آروان Object Storage (سازگار S3) — خارج از سرور
#
# هدف: هیچ بکاپی فقط روی خودِ سرور نماند (ریسک مرگ دیسک = مرگ همهٔ داده‌ها).
# این اسکریپت جدیدترین فایل‌های backups/*.sql.gz را با امضای AWS SigV4
# به باکت آروان آپلود می‌کند؛ بدون rclone و بدون aws-cli (فقط curl + python3).
#
# تنظیمات (همه از .env.production خوانده می‌شوند — هرگز hardcode نشوند):
#   ARVAN_S3_ENDPOINT   مثل https://s3.ir-thr-at1.arvanstorage.ir
#   ARVAN_S3_BUCKET     نام باکت (پرایوت، نه پابلیک!)
#   ARVAN_S3_ACCESS_KEY کلید دسترسی آروان
#   ARVAN_S3_SECRET_KEY کلید مخفی آروان
#   ARVAN_S3_REGION     (اختیاری، پیش‌فرض ir-thr-at1)
#   ARVAN_SYNC_DAYS     (اختیاری، پیش‌فرض ۷ — فقط فایل‌های این چند روز اخیر)
#
# idempotent: فایل آپلودشده با نام+sha256 در .offsite-synced ثبت می‌شود و
# تکرار اجرا فایل تغییریافته را دوباره می‌رود (overwrite روی همان key).
set -eu
umask 077

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
BACKUP_DIR=${BACKUP_DIR:-"$ROOT_DIR/backups"}
ENV_FILE=${ENV_FILE:-"$ROOT_DIR/.env.production"}

if [ ! -f "$ENV_FILE" ]; then
  echo "offsite-sync: $ENV_FILE not found — cannot read ARVAN_S3_* config" >&2
  exit 1
fi

read_env() {
  grep -E "^$1=" "$ENV_FILE" 2>/dev/null | head -1 | cut -d= -f2- | tr -d '"' | tr -d '\r'
}

ENDPOINT=$(read_env ARVAN_S3_ENDPOINT)
BUCKET=$(read_env ARVAN_S3_BUCKET)
ACCESS=$(read_env ARVAN_S3_ACCESS_KEY)
SECRET=$(read_env ARVAN_S3_SECRET_KEY)
REGION=$(read_env ARVAN_S3_REGION)
DAYS=$(read_env ARVAN_SYNC_DAYS)

if [ -z "$ENDPOINT" ] || [ -z "$BUCKET" ] || [ -z "$ACCESS" ] || [ -z "$SECRET" ]; then
  echo "offsite-sync: ARVAN_S3_ENDPOINT/BUCKET/ACCESS_KEY/SECRET_KEY missing in $ENV_FILE — offsite backup NOT active" >&2
  exit 2
fi
[ -n "$REGION" ] || REGION=ir-thr-at1
[ -n "$DAYS" ] || DAYS=7
mkdir -p "$BACKUP_DIR"

python3 - "$ENDPOINT" "$BUCKET" "$ACCESS" "$SECRET" "$REGION" "$DAYS" "$BACKUP_DIR" <<'PY'
import hashlib, hmac, json, os, sys, time
from datetime import datetime, timezone
import urllib.request

endpoint, bucket, access, secret, region, days_s, backup_dir = sys.argv[1:8]
days = float(days_s)
host = endpoint.split("://", 1)[1].rstrip("/")
now = time.time()
state_path = os.path.join(backup_dir, ".offsite-synced")
state = {}
if os.path.exists(state_path):
    for line in open(state_path, encoding="utf-8"):
        parts = line.strip().split(":", 1)
        if len(parts) == 2:
            state[parts[0]] = parts[1]

def sigv4_headers(method, key, payload_hash):
    amzdate = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    datestamp = amzdate[:8]
    canonical = "\n".join([
        method,
        f"/{bucket}/{key}",
        "",
        f"host:{host}",
        f"x-amz-content-sha256:{payload_hash}",
        f"x-amz-date:{amzdate}",
        "",
        "host;x-amz-content-sha256;x-amz-date",
        payload_hash,
    ])
    scope = f"{datestamp}/{region}/s3/aws4_request"
    sts = "AWS4-HMAC-SHA256\n" + amzdate + "\n" + scope + "\n" + hashlib.sha256(canonical.encode()).hexdigest()
    def hm(key_b, msg):
        return hmac.new(key_b, msg.encode(), hashlib.sha256).digest()
    k = hm(("AWS4" + secret).encode(), datestamp)
    k = hm(k, region); k = hm(k, "s3"); k = hm(k, "aws4_request")
    signature = hmac.new(k, sts.encode(), hashlib.sha256).hexdigest()
    return {
        "Host": host,
        "X-Amz-Date": amzdate,
        "X-Amz-Content-Sha256": payload_hash,
        "Authorization": (
            f"AWS4-HMAC-SHA256 Credential={access}/{scope}, "
            "SignedHeaders=host;x-amz-content-sha256;x-amz-date, "
            f"Signature={signature}"
        ),
    }

empty_hash = hashlib.sha256(b"").hexdigest()
uploaded, skipped, failed = 0, 0, 0
for name in sorted(os.listdir(backup_dir)):
    if not name.endswith(".sql.gz"):
        continue
    path = os.path.join(backup_dir, name)
    if not os.path.isfile(path):
        continue
    if now - os.path.getmtime(path) > days * 86400:
        continue
    sha = hashlib.sha256(open(path, "rb").read(1 << 20)).hexdigest() + ":" + str(os.path.getsize(path))
    if state.get(name) == sha:
        skipped += 1
        continue
    key = f"vodda/{name}"
    payload_hash = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            payload_hash.update(chunk)
    body = open(path, "rb").read()
    headers = sigv4_headers("PUT", key, payload_hash.hexdigest())
    req = urllib.request.Request(f"https://{host}/{bucket}/{key}", data=body,
                                 headers=headers, method="PUT")
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            if resp.status in (200, 201):
                state[name] = sha
                uploaded += 1
                print(f"offsite-sync: uploaded {name} ({os.path.getsize(path)//1024} KiB)")
            else:
                failed += 1
                print(f"offsite-sync: unexpected status {resp.status} for {name}", file=sys.stderr)
    except Exception as exc:
        failed += 1
        print(f"offsite-sync: FAILED {name}: {exc}", file=sys.stderr)

with open(state_path, "w", encoding="utf-8") as f:
    for k, v in state.items():
        f.write(f"{k}:{v}\n")
os.chmod(state_path, 0o600)

print(json.dumps({"uploaded": uploaded, "skipped": skipped, "failed": failed}))
if failed:
    sys.exit(3)
PY
