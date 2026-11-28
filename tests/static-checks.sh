#!/bin/bash
# Read-only checks. Safe to run on every change: creates no data. Usage: tests/static-checks.sh [base-url]
cd "$(dirname "$0")/.."; BASE=${1:-https://kemet-egypt.onrender.com}; F=0
ok(){ echo "PASS $1"; }; bad(){ echo "FAIL $1"; F=1; }
for f in js/*.js sw.js; do node --check "$f" 2>/dev/null && : || bad "syntax $f"; done; ok "all JS files parse"
for tok in $(grep -rIoh "eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*" config.js js 2>/dev/null | sort -u); do python3 -c "import sys,base64,json;p=sys.argv[1].split('.')[1];p+='='*(-len(p)%4);sys.exit(0 if json.loads(base64.urlsafe_b64decode(p)).get('role')=='service_role' else 1)" "$tok" && bad "service_role JWT in client code"; done; ok "no service_role key in client code"
grep -rIl -i "aulagifts\|aula gifts" --include=*.html --include=*.js --include=*.json --include=*.xml . 2>/dev/null | grep -v "^./tests\|^./.github\|^./supabase" | grep -q . && bad "Aula branding found" || ok "no Aula branding"
grep -rIl "sk_live\|sk_test\|egy_sk_" --include=*.html --include=*.js . 2>/dev/null | grep -q . && bad "secret-looking key in client code" || ok "no secret keys in client code"
for p in / /listings.html /destinations.html /partners.html /login.html /signup.html /about.html /privacy.html /terms.html /refund.html /contact.html /admin/ /robots.txt /sitemap.xml /manifest.webmanifest /sw.js; do
  c=$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 "$BASE$p"); [ "$c" = 200 ] && ok "$p 200" || bad "$p returned $c"; done
c=$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 "$BASE/no-such-page-xyz"); [ "$c" = 404 ] && ok "unknown page gives 404" || bad "404 page returned $c"
exit $F
