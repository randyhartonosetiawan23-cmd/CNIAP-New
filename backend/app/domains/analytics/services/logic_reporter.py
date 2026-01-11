"""
[LOGIC TEMPLATE] Anomaly Narrative Generator (Rule-Based Intelligence)
----------------------------------------------------------------------
Modul ini bertanggung jawab mengubah data anomali mentah (angka/metric)
menjadi Laporan Investigasi Naratif yang lengkap, detail, dan mudah
dipahami oleh manusia (Admin).

Focus:
- 5W1H (Who, What, Where, When, Why, How)
- Contextual Awareness (Lokasi, Perangkat, Situs yang dikunjungi)
- Actionable Insights (Saran Tindakan)
"""

from dataclasses import dataclass, field
from datetime import datetime

from app.domains.academic.schemas.calendar_schemas import TimeContext


@dataclass
class AnomalyContext:
    # 1. Subject (Who)
    username: str
    user_role: str          # e.g., "Mahasiswa", "Dosen", "Staff"
    device_name: str        # e.g., "iPhone 13", "Windows 11-Desktop"
    device_mac: str
    ip_address: str

    # 2. Location (Where)
    location_building: str  # e.g., "Gedung Rektorat Lt.2"
    location_ap: str        # e.g., "AP-Corridor-01"

    # 3. Activity (What & How)
    anomaly_type: str       # e.g., "BRUTE_FORCE", "DATA_EXFILTRATION", "SITE_ACCESS"
    target_site: str | None = None  # e.g., "scopus.com", "judionline.xyz"
    activity_count: int = 0            # e.g., 50x login attempts
    data_volume_mb: float = 0.0        # e.g., 500 MB

    # 4. Timeline
    timestamp: datetime = field(default_factory=datetime.now)
    duration_seconds: int = 0

    # 5. Baseline (Normal vs Anomaly)
    baseline_avg: float = 0.0  # Rata-rata normal user ini
    deviation_percent: float = 0.0 # Seberapa jauh menyimpang (e.g., 500%)

    # 6. Context
    time_context: TimeContext | None = None


class LogicReporter:
    """
    [EXPERT SYSTEM] Contextual Narrative Engine.
    
    Category: Rule-Based Intelligence
    Purpose: Transforms statistical anomalies into explainable forensic reports.
    Characteristics: Deterministic, Auditable, Verifiable.
    """

    def generate_report(self, ctx: AnomalyContext) -> str:
        # Header Laporan
        header = self._build_header(ctx)

        # Body Laporan (Sesuai Tipe Anomali)
        if ctx.anomaly_type == "BRUTE_FORCE":
            body = self._template_brute_force(ctx)
        elif ctx.anomaly_type == "DATA_EXFILTRATION":
            body = self._template_data_exfiltration(ctx)
        elif ctx.anomaly_type == "SUSPICIOUS_SITE_ACCESS":
            body = self._template_site_access(ctx)
        else:
            body = self._template_generic(ctx)

        # Footer (Rekomendasi Terpisah)
        footer = self._build_action_plan(ctx)

        return f"{header}\n\n{body}\n\n{footer}"

    def _build_header(self, ctx: AnomalyContext) -> str:
        severity_icon = "🔴" if "CRITICAL" in self._calculate_severity(ctx) else "🟡"

        context_str = "N/A"
        if ctx.time_context:
            context_str = f"{ctx.time_context.day_type}"
            if ctx.time_context.is_night_shift:
                context_str += " (Night Shift)"

        return (
            f"{severity_icon} **SECURITY INCIDENT REPORT**\n"
            f"━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
            f"ID Insiden     : {ctx.username}-{int(ctx.timestamp.timestamp())}\n"
            f"Waktu Kejadian : {ctx.timestamp.strftime('%Y-%m-%d %H:%M:%S')}\n"
            f"Konteks Waktu  : **{context_str}**\n"
            f"Klasifikasi    : **{self._calculate_severity(ctx)}**\n"
            f"Engine Status  : DETERMINISTIC (Rule-Based Verification)"
        )

    def _build_action_plan(self, ctx: AnomalyContext) -> str:
        """
        Memisahkan tindakan otomatis sistem vs tindakan manual admin.
        Penting untuk kejelasan operasional.
        """
        # 1. System Actions (Apa yang SUDAH dilakukan)
        system_actions = []
        if "CRITICAL" in self._calculate_severity(ctx):
             system_actions.append("✅ **AUTO-BLOCK**: IP Address diblokir sementara (5 menit) oleh Firewall.")
             system_actions.append("✅ **LOGGING**: Event dicatat dalam Audit Trail (Immutable).")
        else:
             system_actions.append("✅ **MONITORING**: Flagging akun untuk pemantauan prioritas.")

        # 2. Admin Actions (Apa yang HARUS dilakukan manusia)
        admin_actions = []
        if ctx.anomaly_type == "BRUTE_FORCE":
            admin_actions.append("👉 **Check Device**: Pastikan perangkat pengguna tidak terinfeksi malware.")
            admin_actions.append("👉 **Force Reset**: Reset password pengguna jika serangan berlanjut.")
        elif ctx.anomaly_type == "DATA_EXFILTRATION":
             admin_actions.append("👉 **Interview**: Hubungi pengguna untuk konfirmasi aktivitas transfer data.")
             admin_actions.append("👉 **DLP Check**: Periksa log DLP untuk melihat jenis file yang dikirim.")
        elif ctx.anomaly_type == "SUSPICIOUS_SITE_ACCESS":
             admin_actions.append("👉 **Block Domain**: Tambahkan domain ke Blacklist DNS.")
             admin_actions.append("👉 **Edukasi**: Berikan peringatan kebijakan penggunaan internet.")

        return (
            "🛡️ **ACTION PLAN (TINDAKAN)**:\n"
            "**A. SYSTEM AUTOMATION (Executed)**:\n" +
            "\n".join(system_actions) + "\n\n"
            "**B. ADMIN ACTION REQUIRED (Pending)**:\n" +
            "\n".join(admin_actions)
        )

    def _template_site_access(self, ctx: AnomalyContext) -> str:
        """
        Template Khusus: Akses Situs Mencurigakan/Terlarang.
        Menjawab: Siapa, Situs Apa, Seberapa Sering, Berapa Banyak Datanya.
        """
        return (
            f"📌 RINGKASAN AKTIVITAS:\n"
            f"Pengguna **{ctx.username}** (Role: {ctx.user_role}) terdeteksi mengakses situs "
            f"kategori berisiko tinggi: **{ctx.target_site}**.\n\n"

            f"🔍 DETAIL FORENSIK (5W1H):\n"
            f"1. **WHO (Identitas & Perangkat)**:\n"
            f"   - Pengguna: {ctx.username}\n"
            f"   - Perangkat: **{ctx.device_name}** (MAC: {ctx.device_mac})\n"
            f"   - IP Address: {ctx.ip_address}\n\n"

            f"2. **WHERE (Lokasi Fisik)**:\n"
            f"   - Gedung: **{ctx.location_building}**\n"
            f"   - Access Point: {ctx.location_ap}\n\n"

            f"3. **WHAT & HOW (Pola Aktivitas)**:\n"
            f"   - Aktivitas: Akses {ctx.target_site} secara intensif.\n"
            f"   - Frekuensi: **{ctx.activity_count} request** dalam {ctx.duration_seconds} detik.\n"
            f"   - Volume Data: **{ctx.data_volume_mb:.2f} MB** (Upload/Download).\n\n"

            f"4. **ANALISIS ANOMALI (Normal vs Abnormal)**:\n"
            f"   - Baseline Normal: Rata-rata trafik pengguna ini < {ctx.baseline_avg:.1f} MB/jam.\n"
            f"   - Deviasi Saat Ini: Melonjak **{ctx.deviation_percent:.1f}%** di atas normal.\n"
            f"   - **KESIMPULAN**: Aktivitas ini SANGAT MENYIMPANG dan berpotensi melanggar kebijakan penggunaan jaringan."
        )

    def _template_brute_force(self, ctx: AnomalyContext) -> str:
        return (
            f"📌 RINGKASAN AKTIVITAS:\n"
            f"Pengguna **{ctx.username}** dicurigai melakukan serangan **Brute Force** (Penebakan Password Masif).\n\n"

            f"🔍 DETAIL FORENSIK (5W1H):\n"
            f"1. **WHO (Identitas)**:\n"
            f"   - Akun Target: {ctx.username}\n"
            f"   - Perangkat Penyerang: **{ctx.device_name}** (IP: {ctx.ip_address})\n\n"

            f"2. **WHERE (Lokasi Serangan)**:\n"
            f"   - Lokasi: **{ctx.location_building}** ({ctx.location_ap})\n\n"

            f"3. **WHAT & HOW (Metode Serangan)**:\n"
            f"   - Metode: Percobaan login gagal beruntun.\n"
            f"   - Intensitas: **{ctx.activity_count} kali gagal** dalam waktu singkat.\n"
            f"   - Durasi: **{ctx.duration_seconds} detik**.\n\n"

            f"4. **ANALISIS & RISIKO**:\n"
            f"   - Indikasi: Kemungkinan perangkat terinfeksi malware, atau serangan aktif oleh pihak tidak bertanggung jawab.\n"
            f"   - Risiko Kebocoran: **TINGGI** jika password berhasil ditebak."
        )

    def _template_data_exfiltration(self, ctx: AnomalyContext) -> str:
        return (
            f"📌 RINGKASAN AKTIVITAS:\n"
            f"Pengguna **{ctx.username}** melakukan transfer data keluar (Upload) dalam jumlah yang tidak wajar.\n\n"

            f"🔍 DETAIL FORENSIK (5W1H):\n"
            f"1. **WHO (Identitas)**:\n"
            f"   - Pengguna: {ctx.username}\n"
            f"   - Perangkat: **{ctx.device_name}**\n\n"

            f"2. **WHAT (Aktivitas Transfer)**:\n"
            f"   - Tujuan Upload: **{ctx.target_site or 'Unknown External Host'}**\n"
            f"   - Volume File: **{ctx.data_volume_mb:.2f} MB**\n"
            f"   - Kecepatan Rata-rata: {(ctx.data_volume_mb * 8) / (ctx.duration_seconds or 1):.2f} Mbps\n\n"

            f"3. **ANALISIS ANOMALI**:\n"
            f"   - Baseline Normal: Pengguna ini biasanya hanya upload ~{ctx.baseline_avg:.1f} MB/jam.\n"
            f"   - Deviasi: **{ctx.deviation_percent:.1f}%** di atas normal.\n"
            f"   - **KESIMPULAN**: Potensi kebocoran data sensitif (Data Leak) atau backup data ilegal via jaringan kampus."
        )

    def _template_generic(self, ctx: AnomalyContext) -> str:
        return (
            f"📌 RINGKASAN AKTIVITAS:\n"
            f"Terdeteksi anomali trafik umum pada pengguna **{ctx.username}**.\n"
            f"Volume trafik: {ctx.data_volume_mb} MB (Anomaly Score: Tinggi)."
        )

    def _build_recommendation(self, ctx: AnomalyContext) -> str:
        rec = "✅ SARAN TINDAKAN (SYSTEM RECOMMENDATION):\n"

        if ctx.anomaly_type == "BRUTE_FORCE":
            rec += (
                "1. [URGENT] Sistem telah memblokir IP **{ctx.ip_address}** sementara (5 menit).\n"
                "2. Admin disarankan melakukan **Reset Password** paksa untuk akun {ctx.username}.\n"
                "3. Periksa perangkat {ctx.device_name} dari virus/malware."
            )
        elif ctx.anomaly_type == "SUSPICIOUS_SITE_ACCESS":
            rec += (
                "1. Blokir akses ke domain **{ctx.target_site}** di Firewall Border.\n"
                "2. Panggil mahasiswa/staff terkait untuk edukasi penggunaan internet sehat.\n"
                "3. Pantau trafik lanjutan selama 24 jam ke depan."
            )
        else:
            rec += "1. Pantau aktivitas pengguna in lebih lanjut.\n2. Hubungi pengguna jika aktivitas berlanjut."

        return rec

    def _calculate_severity(self, ctx: AnomalyContext) -> str:
        # 1. Contextual Modifier
        risk_modifier = 0
        if ctx.time_context:
            if ctx.time_context.is_night_shift:
                risk_modifier += 1 # Night shift always riskier
            if ctx.time_context.day_type == "Holiday":
                risk_modifier += 1 # Activity on holiday is suspicious

            # Exam Context: Suppress Volume Anomalies, Elevate Cheating/Site anomalies
            if ctx.time_context.day_type == "Exam Day":
                if ctx.anomaly_type == "SUSPICIOUS_SITE_ACCESS":
                    risk_modifier += 2 # Cheating attempt?
                elif "traffic" in ctx.anomaly_type.lower():
                     risk_modifier -= 1 # Mass upload of exam answers

        # 2. Logic Evaluation
        if ctx.anomaly_type == "BRUTE_FORCE" and ctx.activity_count > 20:
            return "CRITICAL (🔴🔴🔴)"

        if ctx.anomaly_type == "DATA_EXFILTRATION":
             # Night Exfiltration is CRITICAL
             if ctx.time_context and ctx.time_context.is_night_shift:
                 return "CRITICAL (🔴🔴🔴) [Night Shift Leak]"
             return "HIGH (🔴🔴)"

        if ctx.anomaly_type == "SUSPICIOUS_SITE_ACCESS" and ctx.data_volume_mb > 100:
            return "HIGH (🔴🔴)"

        if ctx.deviation_percent > 500:
             if risk_modifier > 0:
                 return "HIGH (🔴🔴)"
             return "MEDIUM (🟡)"

        return "MEDIUM (🟡)"
