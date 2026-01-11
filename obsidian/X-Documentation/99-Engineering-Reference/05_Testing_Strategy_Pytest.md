# Referensi Strategi & Otomasi Pengujian

> **Versi Dokumen**: 2.0.0 (Deepened) | **Pembaruan Terakhir**: Januari 2026
> **Alat Utama**: `pytest` | **Paradigma**: Test-Driven Development (TDD) & Property-Based Testing

Dokumen ini menjabarkan metodologi pengujian tingkat lanjut yang memastikan ketahanan (resilience) dan keandalan sistem CNIAP di bawah kondisi beban yang bervariasi.

---

## 1. Property-Based Testing (PBT)

Selain tes fungsional biasa, kami menggunakan PBT untuk menemukan "edge cases" yang tidak terpikirkan oleh developer secara manual.

### Contoh dengan `Hypothesis`
```python
from hypothesis import given, strategies as st

# Menguji fungsi perhitungan diskon voucher
@given(st.integers(min_value=0, max_value=1_000_000))
def test_calculate_discount_never_exceeds_total(amount):
    discount = calculate_discount(amount)
    assert discount <= amount
    assert discount >= 0
```
**Keuntungan**: `Hypothesis` akan secara otomatis mencoba ribuan kombinasi input (0, angka negatif, angka sangat besar, dll.) untuk mencari kegagalan.

---

## 2. Advanced Mocking: External Services

Menguji komponen yang berkomunikasi dengan Redis atau RabbitMQ tanpa harus menjalankan service aslinya.

### Mocking Message Broker (RabbitMQ)
```python
from unittest.mock import AsyncMock
import pytest

@pytest.mark.asyncio
async def test_publish_message_calls_exchange(mocker):
    # Mock aio-pika connection and channel
    mock_channel = AsyncMock()
    mocker.patch("aio_pika.connect_robust", return_value=AsyncMock(channel=AsyncMock(return_value=mock_channel)))
    
    await publisher.publish("test.key", {"data": 123})
    
    # Pastikan exchange.publish dipanggil dengan argumen yang benar
    mock_channel.default_exchange.publish.assert_called_once()
```

---

## 3. Pengujian Performa & Regresi (Performance Testing)

Kami memantau durasi eksekusi fungsi kritis untuk mendeteksi penurunan performa sebelum di-deploy.

### Sederhana dengan `pytest-benchmark`
```python
def test_parsing_netflow_performance(benchmark):
    raw_packet = b'\x00\x09...' # 1KB dummy data
    # Jalankan fungsi ribuan kali dan ukur statistiknya
    result = benchmark(parse_netflow_v9, raw_packet)
    assert result is not None
```
Jika waktu eksekusi naik signifikan dibandingkan commit sebelumnya, pipeline CI akan memberikan peringatan.

---

## 4. Integration Testing dengan Testcontainers

Untuk tes integrasi yang sangat akurat, kami menggunakan kontainer database asli yang bersifat sementara.

```python
# conftest.py (contoh konseptual)
from testcontainers.postgres import PostgresContainer

@pytest.fixture(scope="session")
def postgres_container():
    with PostgresContainer("postgres:16-alpine") as postgres:
        yield postgres.get_connection_url()
```
**Nilai Tambah**: Menghindari masalah "database kotor" di lingkungan CI yang digunakan bersama.

---

## 5. Simulasi Kegagalan (Chaos Engineering Lite)

Gunakan `pytest` untuk memastikan kode kita menangani error dependensi dengan anggun (*gracefully*).

```python
async def test_api_handles_database_timeout(mocker, client):
    # Paksa repository melempar TimeoutError
    mocker.patch("app.repositories.UserRepository.get", side_effect=TimeoutError())
    
    response = await client.get("/users/1")
    
    # Pastikan API tidak crash (500), tapi mengembalikan 503 (Service Unavailable)
    assert response.status_code == 503
    assert "Database timeout" in response.json()["detail"]
```

---

## 6. Standar Cakupan (Coverage Gate)

Kami mewajibkan minimum **80% total coverage**, namun untuk modul kritis (Security, Billing), targetnya adalah **100%**.

### Aturan Wajib
1.  **Branch Coverage**: Bukan hanya baris yang tereksekusi, tapi semua cabang logika (`if/else`).
2.  **Snapshot Testing**: Untuk API response yang sangat besar, gunakan snapshot testing untuk memantau perubahan skema data secara tidak sengaja.

---

## 7. Referensi Eksternal

*   [Hypothesis Documentation](https://hypothesis.readthedocs.io/)
*   [Testcontainers Python](https://testcontainers-python.readthedocs.io/)
*   [Pytest Benchmark Guide](https://pytest-benchmark.readthedocs.io/)
