# Referensi Komunikasi Antar-Layanan (Inter-Service)

> **Versi Dokumen**: 3.0.0 (Gold Standard) | **Pembaruan Terakhir**: Januari 2026
> **Async**: RabbitMQ (AMQP 0-9-1) | **Sync**: gRPC (Protobuf) | **Event Schema**: CloudEvents

Dokumen ini mengatur bagaimana layanan Backend, Engines (Go/Rust), dan Workers saling bertukar data. Stabilitas sistem terdistribusi bergantung sepenuhnya pada protokol ini.

---

## 1. Pola Komunikasi: Kapan Menggunakan Apa?

Kami menggunakan pendekatan **Hybrid Communication**.

| Kriteria | Async Messaging (RabbitMQ) | Sync RPC (gRPC) | REST API (HTTP/2) |
| :--- | :--- | :--- | :--- |
| **Tujuan** | Decoupling, Distribusi Beban | Real-time Request/Response | Public API, Integrasi Web |
| **Karakter** | "Fire and Forget" | Low Latency, Strict Contract | Human Readable, Flexible |
| **Contoh CNIAP** | NetFlow Ingest, Email Notifikasi | Backend query status ke Go Engine | Frontend ke Backend |

---

## 2. RabbitMQ: Tulang Punggung Asinkron

### 2.1 Topologi Exchange (Wajib)
Jangan kirim langsung ke Queue. Gunakan **Exchange**.

*   **Tipe**: `Topic Exchange` (paling fleksibel).
*   **Naming Convention**: `cniap.<domain>.<event>`
    *   Contoh: `cniap.network.snmp_trap_received`

### 2.2 Durability & Reliability
Agar pesan tidak hilang saat broker crash:
1.  **Queue**: `durable = true`
2.  **Message**: `delivery_mode = 2` (Persistent)
3.  **Publisher**: `publisher_confirms = true` (Tunggu ACK dari broker)

### 2.3 Strategi Retry & Dead Letter (DLX)
Kesalahan pemrosesan pesan (consumer error) tidak boleh memblokir antrian.

**Flow:**
1.  **Main Queue**: `audit_logs`
2.  **Error Consumer**: Nack/Reject -> Masuk ke DLX.
3.  **DLX (Dead Letter Exchange)**: Routing ke antrian tunggu.
4.  **Wait Queue**: `audit_logs.wait.5m` (TTL 5 menit).
5.  **TTL Expire**: Pesan otomatis masuk kembali ke Main Queue.
6.  **Max Retries**: Jika gagal > 5x, pindahkan ke `audit_logs.error` (Butuh intervensi manusia).

---

## 3. High-Performance RPC dengan gRPC

Layanan internal (misal: Backend ingin memutus koneksi user via Radius Engine) menggunakan gRPC.

### 3.1 Definisi Protobuf (`.proto`)
Simpan semua file proto di repositori terpusat atau folder `shared/proto`.

```protobuf
syntax = "proto3";

package cniap.radius.v1;

service RadiusControl {
  // Unary Call
  rpc DisconnectUser (DisconnectRequest) returns (DisconnectResponse);
}

message DisconnectRequest {
  string username = 1;
  string nas_ip = 2;
  string session_id = 3;
}

message DisconnectResponse {
  bool success = 1;
  string message = 2;
}
```

### 3.2 Best Practices Protobuf
*   **Backward Compatibility**: Jangan pernah mengubah ID field (`tag number`) yang sudah ada. Jangan menghapus field, cukup tandai `deprecated`.
*   **Enam/String**: Gunakan Enum untuk status yang pasti.

---

## 4. Standar Schema Payload (Event-Driven)

Untuk payload RabbitMQ, gunakan struktur JSON standar yang membungkus data.

```json
{
  "specversion": "1.0",
  "type": "cniap.billing.voucher_created",
  "source": "/domain/billing",
  "id": "A234-1234-1234",
  "time": "2026-01-04T10:00:00Z",
  "datacontenttype": "application/json",
  "data": {
    "voucher_code": "V-12345",
    "amount": 50000,
    "created_by": 1
  }
}
```

---

## 5. Implementasi Code (Python Consumer)

Menggunakan library `aio-pika` untuk async consumer yang robust.

```python
import aio_pika

async def consume_audit_logs():
    connection = await aio_pika.connect_robust("amqp://guest:guest@localhost/")
    channel = await connection.channel()
    
    # Set QoS (Prefetch Count) agar memory consumer tidak meledak
    await channel.set_qos(prefetch_count=10)
    
    queue = await channel.declare_queue("audit_logs", durable=True)
    
    async with queue.iterator() as queue_iter:
        async for message in queue_iter:
            async with message.process():
                # Logika proses...
                print(message.body)
```

---

## 6. Referensi Eksternal

*   [RabbitMQ Reliability Guide](https://www.rabbitmq.com/reliability.html)
*   [gRPC Core Concepts](https://grpc.io/docs/what-is-grpc/core-concepts/)
*   [CloudEvents JSON Format](https://github.com/cloudevents/spec/blob/v1.0.2/cloudevents/formats/json-format.md)
