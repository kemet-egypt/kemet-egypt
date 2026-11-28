#!/bin/bash
# Card payment journey (Paymob adapter) in MOCK mode: no real money, no Paymob network call.
# Needs /tmp/cfg.txt, function secrets PAYMOB_MOCK=kemet-test-only-7731 and PAYMOB_HMAC_SECRET=$HM (temporary test value).
B=$RANDOM$RANDOM; U=$(sed -n 1p /tmp/cfg.txt); K=$(sed -n 2p /tmp/cfg.txt); PW='Test#12345pw'; HM='kemet-temp-test-hmac-7731'; ok=0; bad=0
chk(){ if [ "$2" = "1" ]; then echo "PASS $1"; ok=$((ok+1)); else echo "FAIL $1 ($3)"; bad=$((bad+1)); fi; }
tok(){ curl -sS "$U/auth/v1/token?grant_type=password" -H "apikey: $K" -H 'Content-Type: application/json' -d "{\"email\":\"$1\",\"password\":\"$PW\"}" | jq -r .access_token; }
for e in ttest.c ttest.d; do curl -sS -o /dev/null "$U/auth/v1/signup" -H "apikey: $K" -H 'Content-Type: application/json' -d '{"email":"'$e'@example.com","password":"'$PW'","data":{"full_name":"Pay Tester","role":"tourist"}}'; done
TC=$(tok ttest.c@example.com); TD=$(tok ttest.d@example.com)
UC=$(curl -sS "$U/auth/v1/user" -H "apikey: $K" -H "Authorization: Bearer $TC" | jq -r .id)
A(){ curl -sS -H "apikey: $K" -H "Authorization: Bearer $1" -H 'Content-Type: application/json' "${@:2}"; }
LID=$(curl -sS "$U/rest/v1/listings?select=id&price_usd=gt.0&order=created_at.asc&limit=1" -H "apikey: $K" | jq -r '.[0].id')
TR=$(A $TC -X POST "$U/rest/v1/trips" -H 'Prefer: return=representation' -d '{"user_id":"'$UC'"}' | jq -r '.[0].id')
A $TC -X POST "$U/rest/v1/trip_items" -d '{"trip_id":"'$TR'","listing_id":"'$LID'","day":"'$(date -d '+40 days' +%F)'","nights":2,"guests":2}' >/dev/null
OID=$(A $TC -X POST "$U/rest/v1/rpc/checkout_trip" -d '{"p_trip":"'$TR'","p_currency":"EGP"}' | tr -d '"')
chk "order created awaiting payment" $([ ${#OID} = 36 ] && echo 1 || echo 0) "$OID"
F="$U/functions/v1/paymob"
R=$(curl -sS -X POST "$F" -H "apikey: $K" -H "Content-Type: application/json" -d '{"order_id":"'$OID'"}'); chk "checkout without sign-in is refused" $(echo "$R" | grep -qi 'sign in' && echo 1 || echo 0) "$R"
R=$(curl -sS -X POST "$F" -H "apikey: $K" -H "Authorization: Bearer $TD" -H "Content-Type: application/json" -d '{"order_id":"'$OID'"}'); chk "another user cannot pay this order" $(echo "$R" | grep -qi 'not found' && echo 1 || echo 0) "$R"
R=$(curl -sS -X POST "$F" -H "apikey: $K" -H "Authorization: Bearer $TC" -H "Content-Type: application/json" -d '{"order_id":"'$OID'","amount":1}')
ATT=$(echo "$R" | jq -r .attempt); CENTS=$(echo "$R" | jq -r .amount_cents); TOT=$(A $TC "$U/rest/v1/orders?id=eq.$OID&select=total_usd" | jq -r '.[0].total_usd')
chk "checkout starts, amount comes from the database not the browser ($CENTS cents EGP for \$$TOT)" $([ "$CENTS" -gt 100 ] && echo 1 || echo 0) "$R"
mk(){ python3 - "$1" "$2" "$3" "$4" "$5" <<'PY'
import sys,json,hmac,hashlib
att,cents,ok,txn,secret=sys.argv[1:6]
o={"amount_cents":int(cents),"created_at":"2026-11-28T20:00:00.000000","currency":"EGP","error_occured":False,"has_parent_transaction":False,"id":int(txn),"integration_id":123,"is_3d_secure":True,"is_auth":False,"is_capture":False,"is_refunded":False,"is_standalone_payment":True,"is_voided":False,"order":{"id":999,"merchant_order_id":att},"owner":1,"pending":False,"source_data":{"pan":"2346","sub_type":"MasterCard","type":"card"},"success":ok=="true"}
f=["amount_cents","created_at","currency","error_occured","has_parent_transaction","id","integration_id","is_3d_secure","is_auth","is_capture","is_refunded","is_standalone_payment","is_voided","order.id","owner","pending","source_data.pan","source_data.sub_type","source_data.type","success"]
def g(o,p):
    for k in p.split("."): o=o[k]
    return o
s="".join(("true" if g(o,x) is True else "false" if g(o,x) is False else str(g(o,x))) for x in f)
print(hmac.new(secret.encode(),s.encode(),hashlib.sha512).hexdigest()); print(json.dumps({"obj":o}),file=sys.stderr)
PY
}
hook(){ local sig body; sig=$(mk "$@" 2>/tmp/body.json); curl -sS -X POST "$F?hook=1&hmac=$sig" -H 'Content-Type: application/json' --data-binary @/tmp/body.json; }
st(){ A $TC "$U/rest/v1/orders?id=eq.$OID&select=status" | jq -r '.[0].status'; }
R=$(curl -sS -X POST "$F?hook=1&hmac=deadbeef" -H 'Content-Type: application/json' -d '{"obj":{"id":1,"success":true}}'); chk "webhook with a wrong signature is rejected" $(echo "$R" | grep -q 'bad signature' && echo 1 || echo 0) "$R"
mk $ATT $CENTS true ${B}1 "wrong-secret" 2>/tmp/body.json >/dev/null; sig=$(mk $ATT $CENTS true ${B}1 "wrong-secret" 2>/dev/null)
R=$(curl -sS -X POST "$F?hook=1&hmac=$sig" -H 'Content-Type: application/json' --data-binary @/tmp/body.json); chk "signature made with the wrong secret is rejected" $(echo "$R" | grep -q 'bad signature' && echo 1 || echo 0) "$R"
chk "order still unpaid after forged callbacks" $([ "$(st)" = awaiting_payment ] && echo 1 || echo 0) "$(st)"
R=$(hook $ATT 100 true ${B}2 "$HM"); chk "correct signature but wrong amount does not mark paid" $([ "$(st)" = awaiting_payment ] && echo 1 || echo 0) "$R $(st)"
R=$(hook $ATT $CENTS false ${B}3 "$HM"); chk "failed payment keeps order unpaid" $([ "$(st)" = awaiting_payment ] && echo 1 || echo 0) "$R $(st)"
R=$(hook $ATT $CENTS true ${B}4 "$HM"); chk "valid signed successful callback marks the order paid" $([ "$(st)" = paid ] && echo 1 || echo 0) "$R $(st)"
R=$(hook $ATT $CENTS true ${B}4 "$HM"); chk "repeat of the same callback is harmless" $(echo "$R" | grep -q 'duplicate\|order_not_awaiting' && echo 1 || echo 0) "$R"
R=$(curl -sS -X POST "$F" -H "apikey: $K" -H "Authorization: Bearer $TC" -H "Content-Type: application/json" -d '{"order_id":"'$OID'"}'); chk "a paid order cannot be paid again" $(echo "$R" | grep -qi 'not waiting' && echo 1 || echo 0) "$R"
N=$(A $TC "$U/rest/v1/notifications?select=title&title=ilike.Payment*" | jq length); chk "tourist got a payment notification" $([ "$N" -ge 1 ] && echo 1 || echo 0) "$N"
R=$(A $TD -X POST "$U/rest/v1/rpc/record_card_payment" -d '{"p_attempt":"'$ATT'","p_txn":"x","p_success":true}' -w ' %{http_code}'); chk "browser users cannot call the payment-recording function directly" $(echo "$R" | grep -qE '(401|403|404)$' && echo 1 || echo 0) "$R"
echo "$ok passed, $bad failed"; [ $bad = 0 ]
