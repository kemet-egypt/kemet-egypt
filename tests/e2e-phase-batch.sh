#!/bin/bash
# Phases 11,13,16,20,37,43: blocked dates, inventory, driver conflicts, pickup details, availability search, finance report.
U=$(sed -n 1p /tmp/cfg.txt); K=$(sed -n 2p /tmp/cfg.txt)
tok(){ curl -sS "$U/auth/v1/token?grant_type=password" -H "apikey: $K" -H 'Content-Type: application/json' -d "{\"email\":\"$1@example.com\",\"password\":\"Test#12345pw\"}" | jq -r .access_token; }
TP=$(tok ttest.p); TT=$(tok ttest.t); TO=$(tok ttest.o); TA=$(tok ttest.a)
r(){ T=$1; shift; M=$1; shift; P=$1; shift; curl -sS -X $M "$U/rest/v1/$P" -H "apikey: $K" -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -H 'Prefer: return=representation' "$@"; }
UT=$(curl -sS "$U/auth/v1/user" -H "apikey: $K" -H "Authorization: Bearer $TT" | jq -r .id)
LID=$(r $TT GET "listings?title=eq.ZZTEST%20Room&select=id" | jq -r '.[0].id'); echo listing $LID
OFF=$((100 + RANDOM % 400)); D1=$(date -d "+$OFF days" +%F); D3=$(date -d "+$((OFF+30)) days" +%F)
r $TP PATCH "listings?id=eq.$LID" -d '{"attributes":{"inventory":1}}' >/dev/null
mk(){ TR=$(r $TT POST trips -d "{\"user_id\":\"$UT\"}" | jq -r '.[0].id'); r $TT POST trip_items -d "{\"trip_id\":\"$TR\",\"listing_id\":\"$LID\",\"day\":\"$1\",\"nights\":2,\"guests\":2}" >/dev/null; r $TT POST rpc/checkout_trip -d "{\"p_trip\":\"$TR\",\"p_currency\":\"USD\"}" | tr -d '"'; }
echo "1 partner blocks $D3..$D3 ; tourist cannot book it:"
r $TP POST availability_blocks -d "{\"listing_id\":\"$LID\",\"start_date\":\"$D3\",\"end_date\":\"$D3\",\"reason\":\"maintenance\"}" | jq -c '.[0].reason'
mk $D3
echo; echo "2 tourist cannot create a block:"; r $TT POST availability_blocks -d "{\"listing_id\":\"$LID\",\"start_date\":\"$D3\",\"end_date\":\"$D3\"}"; echo
echo "3 availability search excludes the blocked listing:"; r $TT POST rpc/available_listing_ids -d "{\"p_from\":\"$D3\",\"p_to\":\"$D3\"}" | jq -c "map(select(.==\"$LID\"))|length"
echo "4 book $D1 (1 unit)"; O1=$(mk $D1); echo $O1
echo "5 second booking same dates must fail (inventory 1):"; mk $D1; echo
echo "6 partner raises inventory to 2:"; ATTR=$(r $TP GET "listings?id=eq.$LID&select=attributes" | jq -c '.[0].attributes + {inventory:2}'); r $TP PATCH "listings?id=eq.$LID" -d "{\"attributes\":$ATTR}" | jq -c '.[0].attributes.inventory'
echo "7 second booking now works:"; O2=$(mk $D1); echo $O2
B1=$(r $TT GET "bookings?order_id=eq.$O1&select=id" | jq -r '.[0].id'); B2=$(r $TT GET "bookings?order_id=eq.$O2&select=id" | jq -r '.[0].id')
echo "8 assign driver Omar to booking 1:"; r $TP POST rpc/assign_driver -d "{\"p_booking\":\"$B1\",\"p_driver\":\"Omar\",\"p_vehicle\":\"CAR-1\"}"; echo
echo "9 same driver on overlapping booking 2 must fail:"; r $TP POST rpc/assign_driver -d "{\"p_booking\":\"$B2\",\"p_driver\":\"omar\",\"p_vehicle\":\"CAR-2\"}"; echo
echo "10 same vehicle must fail:"; r $TP POST rpc/assign_driver -d "{\"p_booking\":\"$B2\",\"p_driver\":\"Salma\",\"p_vehicle\":\"car-1\"}"; echo
echo "11 different driver and vehicle ok:"; r $TP POST rpc/assign_driver -d "{\"p_booking\":\"$B2\",\"p_driver\":\"Salma\",\"p_vehicle\":\"CAR-2\"}"; echo
echo "12 tourist cannot assign:"; r $TT POST rpc/assign_driver -d "{\"p_booking\":\"$B2\",\"p_driver\":\"X\",\"p_vehicle\":\"Y\"}"; echo
echo "13 tourist sets pickup:"; r $TT POST rpc/set_pickup -d "{\"p_booking\":\"$B1\",\"p_pickup\":\"Cairo Airport T3\",\"p_dropoff\":\"Nile Hotel\",\"p_time\":\"09:30\",\"p_phone\":\"+201000000000\"}"; echo
r $TP GET "bookings?id=eq.$B1&select=pickup_place,pickup_time,driver_name,vehicle_label,total_usd" | jq -c '.[0]'
echo "14 other user cannot set pickup:"; r $TO POST rpc/set_pickup -d "{\"p_booking\":\"$B1\",\"p_pickup\":\"x\",\"p_dropoff\":\"y\",\"p_time\":\"1\",\"p_phone\":\"2\"}"; echo
echo "15 admin report:"; r $TA POST rpc/admin_report -d "{\"p_from\":\"2026-01-01\",\"p_to\":\"2027-12-31\"}" | jq -c '.[0:2]'
echo "16 tourist report denied:"; r $TT POST rpc/admin_report -d "{\"p_from\":\"2026-01-01\",\"p_to\":\"2027-12-31\"}"; echo
echo "cleanup: restore inventory, remove block"; r $TP DELETE "availability_blocks?listing_id=eq.$LID" >/dev/null
