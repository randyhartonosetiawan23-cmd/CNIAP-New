#!/bin/bash
set -e

# ==============================================================================
# CNIAP 2026 Universal Certificate Generator
# ==============================================================================
# Generates valid mTLS certificates with Subject Alternative Names (SANs) for:
# - PostgreSQL
# - Redis
# - RabbitMQ
# - FreeRADIUS
#
# Standards:
# - RFC 2818 (SANs required, CN ignored by modern Go/Rust)
# - RSA 2048 (Performance/Security Balance for Internal Dev)
# - SHA256 Signature
# ==============================================================================

# Root directory for all certs
BASE_DIR="$(pwd)/certs"
mkdir -p "$BASE_DIR"

# CA Configuration
CA_KEY="$BASE_DIR/ca.key"
CA_CRT="$BASE_DIR/ca.crt"
CA_SUBJ="/C=ID/ST=Kalimantan Selatan/L=Tanah Laut/O=Politala/OU=CNIAP_IT/CN=CNIAP_Root_CA"

# 1. Generate Root CA (valid 10 years)
if [ ! -f "$CA_CRT" ]; then
    echo "🔐 Generating Root CA..."
    # Create CA config
    cat > "$BASE_DIR/ca.cnf" <<EOF
[req]
distinguished_name = req_distinguished_name
x509_extensions = v3_ca
prompt = no

[req_distinguished_name]
C = ID
ST = Kalimantan Selatan
L = Tanah Laut
O = Politala
OU = CNIAP_IT
CN = CNIAP_Root_CA

[v3_ca]
basicConstraints = critical, CA:TRUE
keyUsage = critical, digitalSignature, cRLSign, keyCertSign
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid:always,issuer
EOF

    echo "🔐 Generating Root CA..."
    openssl req -new -x509 -nodes -days 3650 -keyout "$CA_KEY" -out "$CA_CRT" -config "$BASE_DIR/ca.cnf"
    rm "$BASE_DIR/ca.cnf"
else
    echo "✅ Root CA exists."
fi

# Function to generate Service Certificates
generate_service_cert() {
    SERVICE=$1
    DIR="$BASE_DIR/$SERVICE"
    CN=$2
    
    mkdir -p "$DIR"
    
    KEY="$DIR/server.key"
    CSR="$DIR/server.csr"
    CRT="$DIR/server.crt"
    EXT="$DIR/server.ext"
    
    # Skip if exists
    if [ -f "$CRT" ]; then
        echo "✅ $SERVICE server certificate exists."
    else
        echo "⚙️ Generating $SERVICE Server Certificate..."
        
        # Private Key
        openssl genrsa -out "$KEY" 2048
        
        # CSR
        openssl req -new -key "$KEY" -out "$CSR" -subj "/C=ID/ST=Kalimantan Selatan/L=Tanah Laut/O=Politala/OU=$SERVICE/CN=$CN"
        
        # Extensions (SANs)
        cat > "$EXT" <<EOF
authorityKeyIdentifier=keyid,issuer
basicConstraints=CA:FALSE
keyUsage = digitalSignature, nonRepudiation, keyEncipherment, dataEncipherment
extendedKeyUsage = serverAuth, clientAuth
subjectAltName = @alt_names

[alt_names]
DNS.1 = $CN
DNS.2 = localhost
DNS.3 = cniap-v2-${SERVICE/-/_}
DNS.4 = $SERVICE
IP.1 = 127.0.0.1
IP.2 = 0.0.0.0
EOF

        # Sign
        openssl x509 -req -in "$CSR" -CA "$CA_CRT" -CAkey "$CA_KEY" -CAcreateserial \
            -out "$CRT" -days 3650 -sha256 -extfile "$EXT"
            
        # Permission Hardening
        chmod 644 "$CRT"
        chmod 600 "$KEY"
        
        # Cleanup
        rm "$CSR" "$EXT"
    fi
}

# Function to generate Client Certificates (mTLS)
generate_client_cert() {
    SERVICE=$1
    DIR="$BASE_DIR/$SERVICE"
    CN="client-$SERVICE"
    
    mkdir -p "$DIR"
    
    KEY="$DIR/client.key"
    CSR="$DIR/client.csr"
    CRT="$DIR/client.crt"
    EXT="$DIR/client.ext"
    
    if [ -f "$CRT" ]; then
        echo "✅ $SERVICE client certificate exists."
    else
        echo "👤 Generating $SERVICE Client Certificate..."
        
        openssl genrsa -out "$KEY" 2048
        openssl req -new -key "$KEY" -out "$CSR" -subj "/C=ID/ST=Kalimantan Selatan/L=Tanah Laut/O=Politala/OU=Client/CN=$CN"
        
        # Extensions (SANs and key usages)
        cat > "$EXT" <<EOF
authorityKeyIdentifier=keyid,issuer
basicConstraints=CA:FALSE
keyUsage = digitalSignature, keyEncipherment
extendedKeyUsage = clientAuth
subjectAltName = DNS:$CN,DNS:localhost,IP:127.0.0.1
EOF

        openssl x509 -req -in "$CSR" -CA "$CA_CRT" -CAkey "$CA_KEY" -CAcreateserial \
            -out "$CRT" -days 3650 -sha256 -extfile "$EXT"
            
        chmod 644 "$CRT"
        chmod 600 "$KEY"
        rm "$CSR" "$EXT"
    fi

    # Distribute CA
    cp "$CA_CRT" "$DIR/ca.crt"
}

# --- PROCESS ---

# Redis (Primary Cache & Broker Backend)
# CN=redis
generate_service_cert "redis" "redis"
generate_client_cert "redis"

# RabbitMQ (Message Broker)
# CN=rabbitmq
generate_service_cert "rabbitmq" "rabbitmq"
generate_client_cert "rabbitmq"

# Postgres (Database)
# CN=db
generate_service_cert "postgres" "db"
generate_client_cert "postgres" # Postgres usually uses password, but client cert good for future

# Radius (Radius Server)
# CN=radius
generate_service_cert "radius" "radius"
# Note: Radius doesn't usually use "client certs" in the same way for connection, 
# but we need server certs for EAP-TLS.

# Radius specific conversion (PEM/DH)
if [ ! -f "$BASE_DIR/radius/dh" ]; then
    echo "🔐 Generating DH parameters for Radius..."
    openssl dhparam -out "$BASE_DIR/radius/dh" 2048
fi

echo "🎉 All certificates (re)generated in $BASE_DIR!"
echo "   Please restart containers to apply changes."
