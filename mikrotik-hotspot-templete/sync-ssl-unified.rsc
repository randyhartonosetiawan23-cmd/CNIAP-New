# 2026-06-04 / Single Unified SAN SSL Certificate Sync Script / RouterOS / none

:log info "Starting Single Unified SAN SSL sync...";

# 1. Konfigurasi file sertifikat tunggal di NMS dan nama tujuan di MikroTik
:local certFile "acc.crt"
:local keyFile "acc.key"
:local finalName "politala-ssl"
:local baseUrl "https://acc.politala.ac.id/.well-known/pki"
:local keyPassphrase "P0L1talaSSLHotspot@2009"

# 2. Hapus sisa file unduhan lama di disk jika ada untuk mencegah konflik
:if ([:len [/file find name=$certFile]] > 0) do={
    /file remove [find name=$certFile];
}
:if ([:len [/file find name=$keyFile]] > 0) do={
    /file remove [find name=$keyFile];
}

# 3. Download sertifikat tunggal via HTTPS dari NMS
:log info "Downloading unified SSL files from NMS..."
:do {
    /tool fetch url=($baseUrl . "/" . $certFile) dst-path=$certFile mode=https check-certificate=no;
    /tool fetch url=($baseUrl . "/" . $keyFile) dst-path=$keyFile mode=https check-certificate=no;
} on-error={
    :log error "Failed to download unified SSL files!";
    :error "Sync aborted: Download failed.";
};

:delay 3s;

# 4. Import public certificate (passphrase kosong)
:if ([:len [/file find name=$certFile]] > 0) do={
    :log info "Importing public certificate..."
    :do {
        /certificate import file-name=$certFile passphrase="";
    } on-error={
        :log error "Failed to import public certificate!";
    };
}

# 5. Import private key
:if ([:len [/file find name=$keyFile]] > 0) do={
    :log info "Importing private key..."
    :do {
        /certificate import file-name=$keyFile passphrase=$keyPassphrase;
    } on-error={
        :log error "Failed to import private key! Check passphrase.";
    };
}

:delay 2s;

# 6. Deteksi nama hasil import default RouterOS (acc.crt_0 atau acc.crt)
:local importedName ""
:if ([:len [/certificate find name="acc.crt_0"]] > 0) do={
    :set importedName "acc.crt_0";
} else={
    :if ([:len [/certificate find name="acc.crt"]] > 0) do={
        :set importedName "acc.crt";
    } else={
        # Fallback jika penamaan berdasarkan Common Name sertifikat
        :local cnName "acc.politala.ac.id"
        :if ([:len [/certificate find name=($cnName . "_0")]] > 0) do={
            :set importedName ($cnName . "_0");
        } else={
            :if ([:len [/certificate find name=$cnName]] > 0) do={
                :set importedName $cnName;
            }
        }
    }
}

# 7. Jalankan Hot-Swap jika sertifikat baru terdeteksi
:if ($importedName != "") do={
    :log info "New certificate imported as '$importedName'. Initiating hot-swap...";

    # A. Alihkan sementara semua layanan yang menggunakan cert 'politala-ssl' ke cert baru ($importedName)
    :if ([:len [/ip service find certificate=$finalName]] > 0) do={
        /ip service set [find certificate=$finalName] certificate=$importedName;
    }
    :if ([:len [/ip hotspot profile find ssl-certificate=$finalName]] > 0) do={
        /ip hotspot profile set [find ssl-certificate=$finalName] ssl-certificate=$importedName;
    }

    # B. Hapus sertifikat lama ($finalName) dari store karena sudah tidak terikat layanan apa pun
    :if ([:len [/certificate find name=$finalName]] > 0) do={
        /certificate remove [find name=$finalName];
    }

    # C. Ubah nama sertifikat baru ($importedName) menjadi nama tetap ($finalName)
    :do {
        /certificate set [find name=$importedName] name=$finalName;
        :log info "Successfully renamed $importedName to $finalName";
    } on-error={
        :log error "Failed to rename certificate $importedName";
    };

    # D. Kembalikan semua konfigurasi layanan untuk menggunakan nama tetap ($finalName)
    :if ([:len [/ip service find certificate=$importedName]] > 0) do={
        /ip service set [find certificate=$importedName] certificate=$finalName;
    }
    :if ([:len [/ip hotspot profile find ssl-certificate=$importedName]] > 0) do={
        /ip hotspot profile set [find ssl-certificate=$importedName] ssl-certificate=$finalName;
    }

} else={
    :log error "Failed to locate newly imported unified certificate!";
}

# 8. Pastikan semua layanan terikat secara absolut ke sertifikat final (Penanganan First-Run & Migrasi)
:log info "Enforcing absolute certificate binding to $finalName..."

:do {
    # Ambil sertifikat www-ssl saat ini
    :local currentCert [/ip service get [find name=www-ssl] certificate];
    :if ($currentCert != $finalName) do={
        /ip service set [find name=www-ssl] certificate=$finalName;
        :log info "WWW-SSL service explicitly bound to $finalName";
    }
    # Pastikan layanan WWW-SSL aktif
    /ip service enable www-ssl;
} on-error={
    :log error "Failed to bind WWW-SSL service to $finalName!";
};

:do {
    # Bind semua profil hotspot yang menggunakan sertifikat lama atau 'none' tapi mengaktifkan HTTPS login
    /ip hotspot profile set [find ssl-certificate="hotspot-ssl"] ssl-certificate=$finalName;
    /ip hotspot profile set [find ssl-certificate="acc-ssl"] ssl-certificate=$finalName;
    /ip hotspot profile set [find ssl-certificate="gitlab-ssl"] ssl-certificate=$finalName;
    /ip hotspot profile set [find ssl-certificate=none login-by~"https"] ssl-certificate=$finalName;
    :log info "Hotspot profiles verified and bound to $finalName";
} on-error={
    :log error "Failed to bind Hotspot Profiles to $finalName!";
};

# 9. Bersihkan file mentah di storage agar aman
:if ([:len [/file find name=$certFile]] > 0) do={
    /file remove [find name=$certFile];
}
:if ([:len [/file find name=$keyFile]] > 0) do={
    /file remove [find name=$keyFile];
}

:log info "Single Unified SSL sync completed successfully.";
