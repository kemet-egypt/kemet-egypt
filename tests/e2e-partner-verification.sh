#!/bin/bash
# Partner verification journey. Needs /tmp/cfg.txt, ttest.a (admin) and ttest.c (tourist) accounts, password Test#12345pw.
U=$(sed -n 1p /tmp/cfg.txt); K=$(sed -n 2p /tmp/cfg.txt); PW='Test#12345pw'; ok=0; bad=0
chk(){ if [ "$2" = "1" ]; then echo "PASS $1"; ok=$((ok+1)); else echo "FAIL $1 ($3)"; bad=$((bad+1)); fi; }
tok(){ curl -sS "$U/auth/v1/token?grant_type=password" -H "apikey: $K" -H 'Content-Type: application/json' -d "{\"email\":\"$1\",\"password\":\"$PW\"}" | jq -r .access_token; }
curl -sS -o /dev/null "$U/auth/v1/signup" -H "apikey: $K" -H 'Content-Type: application/json' -d '{"email":"ttest.p@example.com","password":"'$PW'","data":{"full_name":"Car Owner","role":"partner"}}'
TP=$(tok ttest.p@example.com); TA=$(tok ttest.a@example.com); TC=$(tok ttest.c@example.com)
PUID=$(curl -sS "$U/auth/v1/user" -H "apikey: $K" -H "Authorization: Bearer $TP" | jq -r .id)
A(){ curl -sS -H "apikey: $K" -H "Authorization: Bearer $1" -H 'Content-Type: application/json' "${@:2}"; }
A $TP -o /dev/null "$U/rest/v1/partners" -H 'Prefer: return=minimal' -d '{"user_id":"'$PUID'","category":"driver","business_name":"ZZTEST Cars","city":"Cairo","status":"draft"}'
PID=$(A $TP "$U/rest/v1/partners?user_id=eq.$PUID&select=id" | jq -r '.[0].id')
chk "partner row created (draft)" $([ "$PID" != "null" ] && [ -n "$PID" ] && echo 1 || echo 0)
R=$(A $TP -X PATCH "$U/rest/v1/partners?id=eq.$PID" -d '{"status":"under_review"}'); chk "submit without documents is rejected" $(echo "$R" | grep -q 'Missing required document' && echo 1 || echo 0) "$R"
python3 -c "
from PIL import Image;Image.new('RGB',(300,200),(120,90,40)).save('/tmp/doc.jpg')"
DOCS='{}'
for k in photo id_front id_back license_front license_back; do
  path="$PUID/$k-1.jpg"
  curl -sS -o /dev/null -X POST "$U/storage/v1/object/verification-docs/$path" -H "apikey: $K" -H "Authorization: Bearer $TP" -H 'Content-Type: image/jpeg' --data-binary @/tmp/doc.jpg
  DOCS=$(echo "$DOCS" | jq -c --arg k $k --arg p "$path" '. + {($k):[$p]}')
done
curl -sS -o /dev/null -X POST "$U/storage/v1/object/listing-photos/$PUID/profile-1.jpg" -H "apikey: $K" -H "Authorization: Bearer $TP" -H 'Content-Type: image/jpeg' --data-binary @/tmp/doc.jpg
R=$(A $TP -X PATCH "$U/rest/v1/partners?id=eq.$PID" -H 'Prefer: return=representation' -d '{"documents":'"$DOCS"',"photo_path":"'$PUID'/profile-1.jpg","details":{"driving_years":"8"},"status":"under_review"}')
chk "submit with photo, ID front/back, licence front/back is accepted" $(echo "$R" | jq -e '.[0].status=="under_review"' >/dev/null 2>&1 && echo 1 || echo 0) "$R"
c1=$(curl -sS -o /dev/null -w '%{http_code}' "$U/storage/v1/object/authenticated/verification-docs/$PUID/id_front-1.jpg" -H "apikey: $K" -H "Authorization: Bearer $TC")
chk "another tourist cannot read the ID document ($c1)" $([ "$c1" != "200" ] && echo 1 || echo 0)
c2=$(curl -sS -o /dev/null -w '%{http_code}' "$U/storage/v1/object/public/verification-docs/$PUID/id_front-1.jpg")
chk "ID document is not public ($c2)" $([ "$c2" != "200" ] && echo 1 || echo 0)
c3=$(curl -sS -o /dev/null -w '%{http_code}' "$U/storage/v1/object/authenticated/verification-docs/$PUID/id_front-1.jpg" -H "apikey: $K" -H "Authorization: Bearer $TA")
chk "admin can read the ID document ($c3)" $([ "$c3" = "200" ] && echo 1 || echo 0)
R=$(A $TP -X POST "$U/rest/v1/listings" -H 'Prefer: return=minimal' -d '{"partner_id":"'$PID'","kind":"car","title":"ZZTEST Car","price_usd":50}' -w '%{http_code}')
chk "unverified partner cannot publish a listing" $(echo "$R" | grep -q '40[0-9]$' && echo 1 || echo 0) "$R"
PV=$(curl -sS "$U/rest/v1/public_partners?id=eq.$PID&select=id" -H "apikey: $K"); chk "not shown publicly before approval" $([ "$PV" = "[]" ] && echo 1 || echo 0) "$PV"
R=$(A $TP -X PATCH "$U/rest/v1/partners?id=eq.$PID" -H 'Prefer: return=representation' -d '{"status":"approved"}'); chk "partner cannot approve themselves" $(echo "$R" | jq -e '.[0].status=="approved"' >/dev/null 2>&1 && echo 0 || echo 1) "$R"
R=$(A $TA -X PATCH "$U/rest/v1/partners?id=eq.$PID" -H 'Prefer: return=representation' -d '{"status":"approved"}'); chk "admin approves" $(echo "$R" | jq -e '.[0].status=="approved"' >/dev/null 2>&1 && echo 1 || echo 0) "$R"
PV=$(curl -sS "$U/rest/v1/public_partners?id=eq.$PID&select=verified,photo_path" -H "apikey: $K"); chk "shown publicly as verified with photo" $(echo "$PV" | jq -e '.[0].verified==true and (.[0].photo_path|length>0)' >/dev/null 2>&1 && echo 1 || echo 0) "$PV"
R=$(A $TP -X POST "$U/rest/v1/listings" -H 'Prefer: return=representation' -d '{"partner_id":"'$PID'","kind":"car","title":"ZZTEST Car","price_usd":50,"price_unit":"per_booking","attributes":{"Year":"2022","Air conditioning":"Yes"},"photos":["a","b","c"],"active":true}')
chk "verified partner can publish and set a price" $(echo "$R" | jq -e '.[0].price_usd==50' >/dev/null 2>&1 && echo 1 || echo 0) "$R"
echo "$ok passed, $bad failed"; [ $bad = 0 ]
