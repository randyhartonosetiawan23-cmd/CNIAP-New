# 2026-06-09 / Single Unified SAN SSL Certificate Sync Script / RouterOS
# CHANGE  : Fixed invalid 'ssl-certificate=none' filter, dead-code step 7D, hardcoded cert names,
#           and improved hotspot profile binding to cover ALL profiles using HTTPS login.
# REASON  : Original script had syntax errors and gaps that could leave hotspot profiles unbound.
# IMPACT  : More robust cert hot-swap; covers all hotspot profiles without hardcoded name list.
# REF     : none

:log info "Starting Single Unified SAN SSL sync...";

# 1. Konfigurasi
:local certFile    "acc.crt"
:local keyFile     "acc.key"
:local finalName   "politala-ssl"
:local baseUrl     "https://acc.politala.ac.id/.well-known/pki"
:local keyPassphrase "P0L1talaSSLHotspot@2009"

# 2. Hapus sisa file unduhan lama di disk jika ada
:if ([:len [/file find name=$certFile]] > 0) do={ /file remove [find name=$certFile]; }
:if ([:len [/file find name=$keyFile]]  > 0) do={ /file remove [find name=$keyFile];  }

# 3. Download sertifikat dan private key dari NMS via HTTPS
:log info "Downloading unified SSL files from NMS...";
:do {
    /tool fetch url=($baseUrl . "/" . $certFile) dst-path=$certFile mode=https check-certificate=no;
    /tool fetch url=($baseUrl . "/" . $keyFile)  dst-path=$keyFile  mode=https check-certificate=no;
} on-error={
    :log error "Failed to download unified SSL files!";
    :error "Sync aborted: Download failed.";
};

:delay 3s;

# 4. Import public certificate (passphrase kosong)
:if ([:len [/file find name=$certFile]] > 0) do={
    :log info "Importing public certificate...";
    :do {
        /certificate import file-name=$certFile passphrase="";
    } on-error={
        :log error "Failed to import public certificate!";
    };
}

# 5. Import private key
:if ([:len [/file find name=$keyFile]] > 0) do={
    :log info "Importing private key...";
    :do {
        /certificate import file-name=$keyFile passphrase=$keyPassphrase;
    } on-error={
        :log error "Failed to import private key! Check passphrase.";
    };
}

:delay 2s;

# 6. Deteksi nama hasil import
#    RouterOS memberi nama berdasarkan filename. Jika cert sudah ada di store ('certificate exists'),
#    RouterOS TIDAK membuat entry baru — kita perlu fallback via common-name search.
:local importedName ""
:local cnName "acc.politala.ac.id"

# 6A. Deteksi berbasis filename (fresh import normal)
:if ([:len [/certificate find name="acc.crt_0"]] > 0) do={
    :set importedName "acc.crt_0";
} else={
    :if ([:len [/certificate find name="acc.crt"]] > 0) do={
        :set importedName "acc.crt";
    } else={
        :if ([:len [/certificate find name=($cnName . "_0")]] > 0) do={
            :set importedName ($cnName . "_0");
        } else={
            :if ([:len [/certificate find name=$cnName]] > 0) do={
                :set importedName $cnName;
            }
        }
    }
}

# 6B. Fallback: Cari berdasarkan common-name
#     Menangani kasus 'certificate exists' — cert sudah ada di store dari run sebelumnya.
#     Jika sudah bernama $finalName → tandai sebagai idempotent (tidak perlu hot-swap).
:if ($importedName = "") do={
    :foreach certId in=[/certificate find common-name=$cnName] do={
        :local cName [/certificate get $certId name];
        :if ($cName = $finalName) do={
            :log info "Certificate already in place as '$finalName'. Will enforce bindings only.";
            :set importedName $finalName;
        } else={
            :if ($importedName = "" || $importedName = $finalName) do={
                :set importedName $cName;
            }
        }
    }
}

# 7. Hot-Swap (dilewati jika cert sudah bernama $finalName — kondisi idempotent)
:if ($importedName = $finalName) do={
    :log info "Certificate '$finalName' is already current. Hot-swap skipped.";
} else={
    :if ($importedName != "") do={
        :log info "New certificate detected as '$importedName'. Initiating hot-swap...";

        # 7A. Alihkan layanan IP ke cert baru sementara
        :if ([:len [/ip service find certificate=$finalName]] > 0) do={
            /ip service set [find certificate=$finalName] certificate=$importedName;
            :log info "IP services temporarily re-bound to $importedName";
        }

        # 7B. Alihkan hotspot profiles ke cert baru sementara
        :if ([:len [/ip hotspot profile find ssl-certificate=$finalName]] > 0) do={
            /ip hotspot profile set [find ssl-certificate=$finalName] ssl-certificate=$importedName;
            :log info "Hotspot profiles temporarily re-bound to $importedName";
        }

        # 7C. Hapus cert lama, rename cert baru ke nama tetap
        :if ([:len [/certificate find name=$finalName]] > 0) do={
            /certificate remove [find name=$finalName];
            :log info "Old certificate '$finalName' removed.";
        }
        :do {
            /certificate set [find name=$importedName] name=$finalName;
            :log info "Certificate renamed: $importedName -> $finalName";
        } on-error={
            :log error "Failed to rename certificate '$importedName' to '$finalName'!";
            :error "Sync aborted: rename failed.";
        };

    } else={
        :log error "Failed to locate newly imported certificate! Sync aborted.";
        :error "Sync aborted: certificate not found after import.";
    }
}


# 8. Enforce binding absolut ke $finalName
#    Menangani: first-run, migrasi dari cert lain, atau profile yang belum pernah punya SSL.
:log info "Enforcing absolute certificate binding to '$finalName'...";

# 8A. WWW-SSL service — gunakan direct name, lebih aman dari [find name=...]
:do {
    # FIX: Gunakan '/ip service get www-ssl certificate' bukan '[find name=www-ssl]'
    :local currentCert [/ip service get www-ssl certificate];
    :if ($currentCert != $finalName) do={
        /ip service set www-ssl certificate=$finalName;
        :log info "www-ssl service bound to $finalName";
    }
    /ip service enable www-ssl;
} on-error={
    :log error "Failed to bind www-ssl to $finalName!";
};

# 8B. Hotspot profiles — cover SEMUA profile yang menggunakan HTTPS login,
#     bukan hanya yang bernama cert tertentu (lebih robust dari versi sebelumnya).
#     FIX: Dihapus hardcoded cert names + invalid 'ssl-certificate=none' filter.
:do {
    # Bind semua profile yang login-by-nya mengandung "https"
    :local profileIds [/ip hotspot profile find login-by~"https"];
    :if ([:len $profileIds] > 0) do={
        /ip hotspot profile set $profileIds ssl-certificate=$finalName;
        :log info "All HTTPS-enabled hotspot profiles bound to $finalName";
    } else={
        :log warning "No hotspot profiles with HTTPS login found.";
    }
} on-error={
    :log error "Failed to bind hotspot profiles to $finalName!";
};

# 9. Bersihkan file raw di storage
:if ([:len [/file find name=$certFile]] > 0) do={ /file remove [find name=$certFile]; }
:if ([:len [/file find name=$keyFile]]  > 0) do={ /file remove [find name=$keyFile];  }

:log info "Single Unified SSL sync completed successfully.";
