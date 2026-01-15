"""
[DEMO] Logic Templates for Rule-Based Detection
-----------------------------------------------
Ini adalah contoh bagaimana kita membuat "Template Cerdas" yang dinamis
tanpa menggunakan AI/LLM.

Konsep:
1. Diagnosis Rule (Cara Tahu): Logika IF/ELSE.
2. Report Template (Cara Lapor): F-String dinamis.
"""

from typing import List


class SecurityEvent:
    def __init__(
        self, user: str, event_type: str, count: int | float, location: str, device: str
    ) -> None:
        self.user = user
        self.event_type = event_type
        self.count = count  # Misal: 50 kali gagal
        self.location = location  # Misal: Gedung A
        self.device = device  # Misal: iPhone 13


class IncidentReporter:

    def diagnose_and_report(self, events: List[SecurityEvent]) -> str:
        reports = []

        for event in events:
            # -------------------------------------------------------------
            # RULE 1: Deteksi BRUTE FORCE
            # Logic: Gagal login > 10 kali dalam waktu singkat
            # -------------------------------------------------------------
            if event.event_type == "LOGIN_FAILED" and event.count > 10:
                # Dynamic Template 1
                msg = (
                    f"🚨 [BRUTE FORCE DETECTED]\n"
                    f"Tersangka: {event.user}\n"
                    f"Aktivitas: Mencoba login paksa {event.count} kali.\n"
                    f"Lokasi: {event.location} (Perangkat: {event.device}).\n"
                    f"Saran: Segera blokir IP atau reset password."
                )
                reports.append(msg)

            # -------------------------------------------------------------
            # RULE 2: Deteksi IMPOSSIBLE TRAVEL
            # Logic: Login di Jakarta, 5 menit kemudian login di Jepang
            # -------------------------------------------------------------
            elif event.event_type == "IMPOSSIBLE_TRAVEL":
                # Dynamic Template 2
                msg = (
                    f"✈️ [IMPOSSIBLE TRAVEL]\n"
                    f"Akun {event.user} login dari 2 lokasi jauh sekaligus.\n"
                    f"Lokasi Awal: Jakarta -> Lokasi Baru: {event.location}.\n"
                    f"Saran: Suspend akun karena indikasi hack."
                )
                reports.append(msg)

            # -------------------------------------------------------------
            # RULE 3: Deteksi TRAFFIC SPIKE (DDoS)
            # Logic: Trafik > 1GB dalam 1 menit
            # -------------------------------------------------------------
            elif event.event_type == "TRAFFIC_SPIKE":
                # Dynamic Template 3
                msg = (
                    f"🌊 [TRAFFIC ANOMALY]\n"
                    f"User {event.user} menyedot bandwidth tidak wajar.\n"
                    f"Volume: {event.count} GB.\n"
                    f"Risiko: Potensi DDoS atau Torrenting ilegal."
                )
                reports.append(msg)

        return "\n\n".join(reports)


# Simulasi Data Masuk
events = [
    SecurityEvent("budi_123", "LOGIN_FAILED", 55, "Gedung Rektorat", "Windows PC"),
    SecurityEvent("siti_456", "TRAFFIC_SPIKE", 2.5, "Asrama Putri", "Laptop HP"),
]

# Jalankan Reporter
reporter = IncidentReporter()
print(reporter.diagnose_and_report(events))
