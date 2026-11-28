#!/bin/bash
# Security audit: the public (anon) key must not read private tables or write anything.
U=$(sed -n 1p /tmp/cfg.txt); K=$(sed -n 2p /tmp/cfg.txt); fail=0
for t in profiles partners bookings orders messages notifications trips trip_items reports availability_blocks destination_bookings; do
  n=$(curl -sS "$U/rest/v1/$t?select=*&limit=5" -H "apikey: $K" | jq 'length' 2>/dev/null)
  if [ "$n" = "0" ]; then echo "PASS anon reads nothing from $t"; else echo "FAIL anon read on $t: $n"; fail=1; fi
done
for call in "listings|{\"title\":\"x\"}" "bookings|{\"total_usd\":1}" "platform_settings|{\"key\":\"x\",\"value\":{}}"; do
  t=${call%%|*}; b=${call#*|}
  code=$(curl -sS -o /dev/null -w '%{http_code}' -X POST "$U/rest/v1/$t" -H "apikey: $K" -H 'Content-Type: application/json' -d "$b")
  if [ "$code" -ge 400 ]; then echo "PASS anon insert into $t rejected ($code)"; else echo "FAIL anon insert into $t ($code)"; fail=1; fi
done
for fn in checkout_trip assign_driver set_pickup admin_report partner_respond; do
  code=$(curl -sS -o /dev/null -w '%{http_code}' -X POST "$U/rest/v1/rpc/$fn" -H "apikey: $K" -H 'Content-Type: application/json' -d '{}')
  if [ "$code" -ge 400 ]; then echo "PASS anon cannot call $fn ($code)"; else echo "FAIL anon called $fn ($code)"; fail=1; fi
done
exit $fail
