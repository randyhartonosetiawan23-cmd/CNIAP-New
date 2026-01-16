# Lampiran (Appendix)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Author**: CNIAP Documentation Team

---

## A. Glosarium Istilah

| Istilah | Definisi |
| :--- | :--- |
| **AAA** | Authentication, Authorization, Accounting. Kerangka kerja keamanan akses jaringan. |
| **CoA** | Change of Authorization. Fitur RADIUS untuk mengubah sesi user secara dinamis (misal: putus koneksi). |
| **IPFIX** | IP Flow Information Export. Standar IETF untuk pengiriman informasi aliran trafik IP (penerus NetFlow). |
| **JWT** | JSON Web Token. Standar terbuka (RFC 7519) untuk mendefinisikan cara aman mempertukarkan informasi antar pihak sebagai objek JSON. |
| **RBAC** | Role-Based Access Control. Metode membatasi akses sistem berdasarkan peran pengguna. |
| **SNMP** | Simple Network Management Protocol. Protokol standar internet untuk mengumpulkan dan mengatur informasi tentang perangkat yang dikelola. |
| **ZTP** | Zero Touch Provisioning. Metode untuk mengatur perangkat secara otomatis segera setelah terhubung ke jaringan. |

---

## B. Kode Status API Standar

CNIAP menggunakan kode status HTTP standar untuk respons API:

*   **200 OK**: Request berhasil.
*   **201 Created**: Resource baru berhasil dibuat (POST).
*   **204 No Content**: Berhasil, tapi tidak ada data yang dikembalikan (DELETE).
*   **400 Bad Request**: Validasi gagal (misal: email tidak valid).
*   **401 Unauthorized**: Token tidak valid atau kadaluwarsa (Login ulang).
*   **403 Forbidden**: Token valid, tapi hak akses kurang (Permission Denied).
*   **404 Not Found**: Resource tidak ditemukan.
*   **429 Too Many Requests**: Terkena Rate Limit.
*   **500 Internal Server Error**: Kesalahan tidak terduga di sisi server (Bug).

---

## C. Daftar Port Default

| Layanan | Port Internal | Port Eksternal | Protokol |
| :--- | :--- | :--- | :--- |
| Nginx (Web) | 80/443 | 80/443 | TCP |
| Backend API | 8000 | - | TCP |
| Database | 5432 | - | TCP |
| Redis | 6379 | - | TCP |
| RabbitMQ | 5672 | - | TCP |
| RADIUS Auth | 1812 | 1812 | UDP |
| RADIUS Acct | 1813 | 1813 | UDP |
| SNMP Trap | 162 | 162 | UDP |
| NetFlow | 2055 | 2055 | UDP |
