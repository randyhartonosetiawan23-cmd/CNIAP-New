#!/bin/bash
set -e

# Directory for certificates
CERT_DIR="backend/radius-config/certs"
mkdir -p "$CERT_DIR"

# Cleanup old certs if requested
if [ "$1" == "clean" ]; then
    echo "Cleaning up old certificates..."
    rm -f $CERT_DIR/*.pem $CERT_DIR/*.key $CERT_DIR/*.crt $CERT_DIR/*.csr
fi

echo "Generating FreeRADIUS Certificates in $CERT_DIR..."

cd "$CERT_DIR"

# 1. Generate CA (Certificate Authority)
if [ ! -f ca.pem ]; then
    echo "-> Generating CA key and certificate..."
    openssl req -new -x509 -keyout ca.key -out ca.pem -days 3650 -nodes \
        -subj "/C=ID/ST=Kalimantan Selatan/L=Tanah Laut/O=Politala/OU=IT/CN=CNIAP Enterprise CA"
else
    echo "-> CA certificate already exists (skipping)."
fi

# 2. Generate Server Certificate
if [ ! -f server.pem ]; then
    echo "-> Generating Server key and request..."
    openssl req -new -keyout server.key -out server.csr -nodes \
        -subj "/C=ID/ST=Kalimantan Selatan/L=Tanah Laut/O=Politala/OU=IT/CN=radius.campus.nms"

    echo "-> Signing Server certificate with CA..."
    # Create simple config for extensions
    cat > server.cnf <<EOF
[v3_req]
keyUsage = critical, digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = @alt_names
[alt_names]
DNS.1 = radius.campus.nms
DNS.2 = localhost
IP.1 = 127.0.0.1
EOF

    openssl x509 -req -in server.csr -CA ca.pem -CAkey ca.key -CAcreateserial \
        -out server.pem -days 3650 -sha256 -extfile server.cnf -extensions v3_req

    rm server.csr server.cnf
else
    echo "-> Server certificate already exists (skipping)."
fi

# 3. Generate Diffie-Hellman Parameters (Fast for dev: 1024, Prod: 2048)
if [ ! -f dh ]; then
    echo "-> Generating DH parameters (this may take a moment)..."
    openssl dhparam -out dh 2048
else
    echo "-> DH parameters already exist (skipping)."
fi

# 4. Set Permissions
chmod 640 *.pem *.key
echo "✅ Certificates generated successfully!"
