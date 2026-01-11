#!/bin/bash
# Download MaxMind GeoLite2 databases
# Requires: MaxMind License Key (free signup at https://www.maxmind.com/en/geolite2/signup)

set -e

GEOIP_DIR="/home/shin/deploy/campus-nms/data/geoip"
MAXMIND_LICENSE_KEY="${MAXMIND_LICENSE_KEY:-your_license_key_here}"

echo "=== MaxMind GeoLite2 Database Download Script ==="
echo ""
echo "Prerequisites:"
echo "1. Sign up for a free MaxMind account: https://www.maxmind.com/en/geolite2/signup"
echo "2. Generate a license key from your MaxMind account"
echo "3. Export: export MAXMIND_LICENSE_KEY=your_license_key"
echo ""

if [ "$MAXMIND_LICENSE_KEY" == "your_license_key_here" ]; then
    echo "ERROR: Please set MAXMIND_LICENSE_KEY environment variable"
    echo "       export MAXMIND_LICENSE_KEY=your_actual_key"
    exit 1
fi

mkdir -p "$GEOIP_DIR"
cd "$GEOIP_DIR"

# Download GeoLite2-City
echo "Downloading GeoLite2-City..."
curl -fsSL -L "https://download.maxmind.com/app/geoip_download?edition_id=GeoLite2-City&license_key=${MAXMIND_LICENSE_KEY}&suffix=tar.gz" -o GeoLite2-City.tar.gz
tar -xzf GeoLite2-City.tar.gz
mv GeoLite2-City_*/GeoLite2-City.mmdb .
rm -rf GeoLite2-City_* GeoLite2-City.tar.gz

# Download GeoLite2-ASN
echo "Downloading GeoLite2-ASN..."
curl -fsSL -L "https://download.maxmind.com/app/geoip_download?edition_id=GeoLite2-ASN&license_key=${MAXMIND_LICENSE_KEY}&suffix=tar.gz" -o GeoLite2-ASN.tar.gz
tar -xzf GeoLite2-ASN.tar.gz
mv GeoLite2-ASN_*/GeoLite2-ASN.mmdb .
rm -rf GeoLite2-ASN_* GeoLite2-ASN.tar.gz

echo ""
echo "=== Download Complete ==="
ls -lh "$GEOIP_DIR"/*.mmdb
