#!/bin/bash
# Runs every backend test. Needs /tmp/cfg.txt (line 1 Supabase URL, line 2 anon key) and the ttest.* accounts.
cd "$(dirname "$0")"; ./static-checks.sh; echo; ./anon-audit.sh; echo; ./e2e-booking-flow.sh; echo; ./e2e-phase-batch.sh
