U=$(sed -n 1p /tmp/cfg.txt); K=$(sed -n 2p /tmp/cfg.txt)
tok(){ curl -sS "$U/auth/v1/token?grant_type=password" -H "apikey: $K" -H 'Content-Type: application/json' -d "{\"email\":\"$1@example.com\",\"password\":\"Test#12345pw\"}" | jq -r .access_token; }
TP=$(tok ttest.p); TT=$(tok ttest.t); TO=$(tok ttest.o)
r(){ T=$1; shift; M=$1; shift; P=$1; shift; curl -sS -X $M "$U/rest/v1/$P" -H "apikey: $K" -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -H 'Prefer: return=representation' "$@"; }
UT=$(curl -sS "$U/auth/v1/user" -H "apikey: $K" -H "Authorization: Bearer $TT" | jq -r .id)
LID=$(r $TT GET "listings?title=eq.ZZTEST%20Room&select=id" | jq -r '.[0].id'); echo listing $LID
D1=$(date -d '+10 days' +%F); D2=$(date -d '+11 days' +%F)
mk(){ # day -> order id
 TR=$(r $TT POST trips -d "{\"user_id\":\"$UT\"}" | jq -r '.[0].id')
 r $TT POST trip_items -d "{\"trip_id\":\"$TR\",\"listing_id\":\"$LID\",\"day\":\"$1\",\"nights\":2,\"guests\":2}" >/dev/null
 r $TT POST rpc/checkout_trip -d "{\"p_trip\":\"$TR\",\"p_currency\":\"EGP\"}" | tr -d '"'; }
O1=$(mk $D1); echo order1 $O1
B1=$(r $TT GET "bookings?order_id=eq.$O1&select=id" | jq -r '.[0].id'); echo booking $B1
echo "--partner sees:"; r $TP GET "bookings?select=id,status,total_usd" | jq -c .
echo "--other user sees:"; r $TO GET "bookings?select=id" | jq -c .
echo "--tourist tries confirm via PATCH:"; r $TT PATCH "bookings?id=eq.$B1" -d '{"status":"confirmed"}'; echo
echo "--tourist tries partner_respond:"; r $TT POST rpc/partner_respond -d "{\"p_booking\":\"$B1\",\"p_action\":\"confirm\"}"; echo
echo "--other tries partner_respond:"; r $TO POST rpc/partner_respond -d "{\"p_booking\":\"$B1\",\"p_action\":\"confirm\"}"; echo
echo "--partner direct PATCH price:"; r $TP PATCH "bookings?id=eq.$B1" -d '{"total_usd":1}'; echo
echo "--partner confirm:"; r $TP POST rpc/partner_respond -d "{\"p_booking\":\"$B1\",\"p_action\":\"confirm\"}"; echo
echo "--complete too early:"; r $TP POST rpc/partner_respond -d "{\"p_booking\":\"$B1\",\"p_action\":\"complete\"}"; echo
echo "--overlap checkout (should fail):"; TR=$(r $TT POST trips -d "{\"user_id\":\"$UT\"}" | jq -r '.[0].id'); r $TT POST trip_items -d "{\"trip_id\":\"$TR\",\"listing_id\":\"$LID\",\"day\":\"$D2\",\"nights\":1}" >/dev/null; r $TT POST rpc/checkout_trip -d "{\"p_trip\":\"$TR\"}"; echo
echo "--chat tourist/partner/outsider:"
r $TT POST messages -d "{\"booking_id\":\"$B1\",\"sender_id\":\"$UT\",\"body\":\"hello\"}" | jq -c '.[0].body'
UP=$(curl -sS "$U/auth/v1/user" -H "apikey: $K" -H "Authorization: Bearer $TP" | jq -r .id)
r $TP POST messages -d "{\"booking_id\":\"$B1\",\"sender_id\":\"$UP\",\"body\":\"welcome\"}" | jq -c '.[0].body'
UO=$(curl -sS "$U/auth/v1/user" -H "apikey: $K" -H "Authorization: Bearer $TO" | jq -r .id)
r $TO POST messages -d "{\"booking_id\":\"$B1\",\"sender_id\":\"$UO\",\"body\":\"spy\"}"; echo
r $TO GET "messages?select=body" | jq -c .; r $TT GET "messages?select=body" | jq -c 'map(.body)'
echo "--report:"; r $TO POST reports -d "{\"reporter_id\":\"$UO\",\"target_type\":\"listing\",\"target_id\":\"$LID\",\"reason\":\"test report\"}" | jq -c '.[0].status'
r $TT GET "reports?select=id" | jq -c .
echo "--notifs tourist:"; r $TT GET "notifications?select=title" | jq -c 'map(.title)'
echo "--tourist cancel order:"; r $TT POST rpc/cancel_order -d "{\"p_order\":\"$O1\"}"; echo; r $TT GET "bookings?order_id=eq.$O1&select=status" | jq -c .
echo "--non admin set order:"; r $TT POST rpc/admin_set_order -d "{\"p_order\":\"$O1\",\"p_status\":\"paid\"}"; echo
echo "--non admin settings write:"; r $TT PATCH "platform_settings?key=eq.fees" -d '{"value":{"platform_fee_pct":0}}'; echo
echo "--tourist update other order:"; r $TO POST rpc/cancel_order -d "{\"p_order\":\"$O1\"}"; echo
