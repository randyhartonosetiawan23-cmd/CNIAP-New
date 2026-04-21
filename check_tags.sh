echo "1) ECR Public tags:"
echo "Postgres (18-alpine):"
curl -fsSL https://public.ecr.aws/v2/docker/library/postgres/tags/list 2>/dev/null | jq -r '.tags[]' 2>/dev/null | grep -E '^18(\.[0-9]+)?-alpine$|^18\.[0-9]+\.[0-9]+-alpine$' | sort -V | tail -n 10 || echo "FAIL"

echo "Redis (8-alpine):"
curl -fsSL https://public.ecr.aws/v2/docker/library/redis/tags/list 2>/dev/null | jq -r '.tags[]' 2>/dev/null | grep -E '^8\.[0-9]+\.[0-9]+-alpine$|^8\.[0-9]+-alpine$' | sort -V | tail -n 10 || echo "FAIL"

echo "RabbitMQ (4.2-management-alpine):"
curl -fsSL https://public.ecr.aws/v2/docker/library/rabbitmq/tags/list 2>/dev/null | jq -r '.tags[]' 2>/dev/null | grep -E '^4\.2\.[0-9]+-management-alpine$|^4\.2-management-alpine$' | sort -V | tail -n 10 || echo "FAIL"

echo ""
echo "2) GHCR timescale tags:"
TOKEN=$(curl -fsSL 'https://ghcr.io/token?scope=repository:timescale/timescaledb:pull' 2>/dev/null | jq -r .token 2>/dev/null)
if [[ -n "$TOKEN" && "$TOKEN" != "null" ]]; then
    curl -fsSL -H "Authorization: Bearer $TOKEN" https://ghcr.io/v2/timescale/timescaledb/tags/list 2>/dev/null | jq -r '.tags[]' 2>/dev/null | grep -E '^2\.[0-9]+\.[0-9]+-pg18$' | sort -V | tail -n 10 || echo "FAIL"
else
    echo "FAIL (Token extraction failed)"
fi

echo ""
echo "3) Quay zabbix tags (server dan web):"
echo "Zabbix Server PgSQL:"
curl -fsSL 'https://quay.io/api/v1/repository/zabbix/zabbix-server-pgsql/tag/?limit=200' 2>/dev/null | jq -r '.tags[]?.name' 2>/dev/null | grep -E '^alpine-7\.4\.[0-9]+$' | sort -V | tail -n 10 || echo "FAIL"

echo "Zabbix Web Nginx PgSQL:"
curl -fsSL 'https://quay.io/api/v1/repository/zabbix/zabbix-web-nginx-pgsql/tag/?limit=200' 2>/dev/null | jq -r '.tags[]?.name' 2>/dev/null | grep -E '^alpine-7\.4\.[0-9]+$' | sort -V | tail -n 10 || echo "FAIL"
