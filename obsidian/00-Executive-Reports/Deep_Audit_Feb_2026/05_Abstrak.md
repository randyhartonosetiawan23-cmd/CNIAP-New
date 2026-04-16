---
title: "ABSTRAK"
tags: [skripsi, appendix, verified]
status: Done
created: 2026-08-01
updated: 2026-01-28
---

# ABSTRAK

**Judul**: Rancang Bangun Platform Intelijen dan Otomasi Jaringan Kampus (*Campus Network Intelligence & Automation Platform*) Berbasis Arsitektur *Hybrid Microservices* dan *Zero Trust Security*.

**Nama**: Randy Hartono Setiawan

---

**Ringkasan**

Pengelolaan jaringan kampus modern menghadapi trilema kompleksitas trafik, ancaman siber, dan ledakan jumlah perangkat pengguna. Pendekatan manajemen tradisional yang bersifat monolitik pada router *edge* telah mencapai titik jenuh, mengakibatkan hambatan kinerja (*resource bottleneck*) dan 'titik buta' visibilitas data. Penelitian ini mengusulkan **CNIAP (Campus Network Intelligence & Automation Platform)**, sebuah solusi orkestrasi jaringan cerdas yang menerapkan pemisahan tegas antara fungsi kontrol (*Control Plane*) dan pemrosesan data (*Data Plane*).

Sistem ini dikembangkan di atas arsitektur **Hybrid Microservices**, menyinergikan fleksibilitas **Python (FastAPI)** untuk logika bisnis kompleks dengan keunggulan performa **Rust** untuk analisis trafik *NetFlow*. Keamanan menjadi prioritas utama dengan penerapan **Zero Trust Architecture** berlapis dan siklus pengembangan aman (**Secure SDLC**). Validasi sistem dilakukan secara komprehensif melalui 2.129 skenario uji otomatis yang mencakup *Chaos Engineering* dan *Property-Based Testing*.

Hasil pengujian membuktikan efektivitas solusi ini: (1) **Eliminasi Beban Router**: Penggunaan CPU Mikrotik turun drastis dari 90% menjadi di bawah 15%; (2) **Performa Tinggi**: *Rust Engine* mampu memproses 2,2 juta paket/detik secara *real-time*; (3) **Responsivitas**: Latensi rata-rata sistem terjaga di bawah 100ms untuk 1.000 pengguna konkuren. Implementasi CNIAP terbukti berhasil mentransformasi infrastruktur jaringan kampus menjadi entitas yang lebih efisien, aman, dan siap menghadapi tantangan skalabilitas masa depan.

**Kata Kunci**: Manajemen Jaringan, Hybrid Microservices, Zero Trust, Rust NetFlow, Secure SDLC, Automation.

---

# ABSTRACT

**Title**: Design and Implementation of Campus Network Intelligence & Automation Platform (CNIAP) Based on Hybrid Microservices Architecture and Zero Trust Security.

**Name**: Randy Hartono Setiawan

---

**Summary**

Modern campus network management faces a trilemma of traffic complexity, cyber threats, and exponential device growth. Traditional monolithic approaches on edge routers have reached saturation, leading to resource bottlenecks and data visibility blind spots. This research proposes **CNIAP (Campus Network Intelligence & Automation Platform)**, an intelligent network orchestration solution that strictly decouples the Control Plane from the Data Plane.

The system is engineered upon a **Hybrid Microservices** architecture, synergizing the flexibility of **Python (FastAPI)** for complex business logic with the high-performance capabilities of **Rust** for *NetFlow* traffic analysis. Security is prioritized through a layered **Zero Trust Architecture** and a rigorous **Secure SDLC** process. System validation involved 2,129 automated test scenarios, including *Chaos Engineering* and *Property-Based Testing*.

Test results demonstrate the solution's effectiveness: (1) **Router Load Elimination**: Mikrotik CPU usage dropped significantly from 90% to under 15%; (2) **High Performance**: The *Rust Engine* processes 2.2 million packets/second in real-time; (3) **Responsiveness**: Average system latency remains under 100ms for 1,000 concurrent users. The implementation of CNIAP successfully transforms campus network infrastructure into a more efficient, secure, and future-proof entity.

**Keywords**: Network Management, Hybrid Microservices, Zero Trust, Rust NetFlow, Secure SDLC, Automation.


---

⛔ Awal &nbsp;&nbsp;&nbsp; [[00_Daftar_Isi_Laporan|🏠 Daftar Isi]] &nbsp;&nbsp;&nbsp; [Selanjutnya ➡️](Glosarium.md)


---

⛔ Awal &nbsp;&nbsp;&nbsp; [[00_Daftar_Isi_Laporan|🏠 Daftar Isi]] &nbsp;&nbsp;&nbsp; [Selanjutnya ➡️](Glosarium.md)
