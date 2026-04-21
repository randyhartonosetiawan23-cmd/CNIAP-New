#!/bin/bash

# Define mapping: target_image source_candidates...
declare -a targets=(
    "postgres:18.3-alpine public.ecr.aws/docker/library/postgres:18.3-alpine ghcr.io/library/postgres:18.3-alpine"
    "redis:8.6.2-alpine public.ecr.aws/docker/library/redis:8.6.2-alpine ghcr.io/library/redis:8.6.2-alpine"
    "rabbitmq:4.2.5-management-alpine public.ecr.aws/docker/library/rabbitmq:4.2.5-management-alpine ghcr.io/library/rabbitmq:4.2.5-management-alpine"
    "timescale/timescaledb:2.26.3-pg18 ghcr.io/timescale/timescaledb:2.26.3-pg18 public.ecr.aws/timescale/timescaledb:2.26.3-pg18"
)

echo "--- Image Pull & Tag Process ---"

for entry in "${targets[@]}"; do
    read -r target sources <<< "$entry"
    success=false
    used_source=""

    for source in $sources; do
        echo "Attempting to pull $source for target $target..."
        if docker pull "$source"; then
            echo "Successfully pulled $source"
            docker tag "$source" "$target"
            success=true
            used_source="$source"
            break
        else
            echo "Failed to pull $source"
        fi
    done

    if [ "$success" = true ]; then
        echo "RESULT: $target - SUCCESS (Source: $used_source)"
    else
        echo "RESULT: $target - FAIL"
    fi
    echo "--------------------------------"
done
