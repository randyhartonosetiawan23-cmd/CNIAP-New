#!/bin/bash
echo "=== AUDIT SUMMARY ==="

echo -e "\n1) BACKEND"
[ -f .audit/backend_outdated.json ] && echo "Total: $(jq '. | length' .audit/backend_outdated.json)" && jq -r 'to_entries | .[:20] | .[] | "\(.key): \(.value.current) -> \(.value.latest)"' .audit/backend_outdated.json

echo -e "\n2) FRONTEND"
[ -f .audit/frontend_outdated.json ] && echo "Total: $(jq '. | length' .audit/frontend_outdated.json)" && jq -r 'to_entries | .[:25] | .[] | "\(.key): \(.value.current) -> \((.value.latest // .value.wanted))"' .audit/frontend_outdated.json

echo -e "\n3) GO"
[ -f .audit/go_outdated_all.json ] && echo "Total: $(jq '. | length' .audit/go_outdated_all.json)"
[ -f .audit/go_updates.txt ] && echo "Important updates:" && grep -Ei "security|networking|rabbitmq|redis|http|crypto|net|amqp" .audit/go_updates.txt | head -n 12

echo -e "\n4) RUST"
[ -f .audit/rust_update_summary.txt ] && echo "Summary:" && cat .audit/rust_update_summary.txt
[ -f .audit/rust_update_dryrun_v2.txt ] && echo "Held/Important:" && grep -Ei "security|tls|tokio|serde|hyper|ring|openssl" .audit/rust_update_dryrun_v2.txt | head -n 10
