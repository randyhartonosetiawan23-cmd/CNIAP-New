# Desain Mesin Widget (Widget Engine Design)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Author**: CNIAP Frontend Team

---

CNIAP tidak menggunakan tampilan dashboard statis (*hardcoded*). Sebaliknya, kami membangun **Dynamic Widget Engine** yang memungkinkan dashboard dikonfigurasi sepenuhnya via JSON (Server-Driven UI).

## 1. Konsep Inti

*   **Widget Definition**: Skema JSON yang mendefinisikan *Tipe Widget* (Chart, Stat, Map) dan *Sumber Data* (API Endpoint).
*   **Grid Layout**: Sistem grid responsif (React Grid Layout) yang menyimpan posisi X,Y,W,H setiap widget.
*   **User Preference**: Setiap user bisa memiliki susunan dashboard unik yang disimpan di database.

## 2. Struktur Schema Widget

Setiap widget di database memiliki kolom `configuration` (JSONB) seperti ini:

```json
{
  "id": "traffic-main-01",
  "type": "TimeSeriesChart",
  "title": "Trafik Backbone Utama",
  "dataSource": {
    "endpoint": "/api/v1/analytics/traffic",
    "interval": "5m",
    "method": "GET"
  },
  "visual": {
    "chartType": "area",
    "colors": ["#0ea5e9", "#f43f5e"],
    "fillOpacity": 0.2
  },
  "refreshRate": 30
}
```

## 3. Komponen Frontend (`DashboardGrid.tsx`)

Frontend bersifat agnostik terhadap jenis data. Ia hanya merender komponen berdasarkan `type`.

```tsx
// Pseudocode Mapping
const WidgetMap = {
  'TimeSeriesChart': <RechartsWidget />,
  'StatCard': <SingleStatWidget />,
  'GeoMap': <LeafletMapWidget />,
  'LogStream': <LogTableWidget />
}
```

## 4. Keuntungan Arsitektur Ini
1.  **Fleksibilitas Tanpa Deploy**: Admin bisa menambah widget baru hanya dengan insert ke DB, tanpa perlu re-deploy frontend.
2.  **Personalisasi**: User bisa memindahkan, mengubah ukuran, atau menyembunyikan widget sesuai kebutuhan kerja mereka.
3.  **Konsistensi**: Semua widget menggunakan komponen UI dasar yang sama, menjamin keseragaman desain.
