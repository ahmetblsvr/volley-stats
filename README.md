# 🏐 SetLine — Sultanlar & Efeler Ligi İstatistik Portalı

**SetLine**, Vodafone Sultanlar Ligi ve SMS Grup Efeler Ligi için maç sonuçları, puan durumu, detaylı boxscore, pasör asist istatistikleri, 6'lı saha rotasyonu analizi, set momentum dalgası, GDS (VAR) raporları ve 2 takım / 2 oyuncu karşılaştırma portalıdır.

🌐 **Canlı Site:** https://ahmetblsvr.github.io/volley-stats/

## Klasör Yapısı

```text
volley-stats/
├── index.html                 # Ana uygulama (GitHub Pages giriş noktası)
├── css/
│   └── styles.css             # Masaüstü & mobil uyumlu tema stilleri
├── js/
│   └── app.js                 # Uygulama mantığı ve görselleştirmeler
├── assets/                    # Kulüp logoları
├── data/                      # Fikstür, takım ve maç istatistik verileri
├── scripts/                   # Veri çekme, hesaplama ve yerel sunucu betikleri
│   ├── auto_sync.py           # Maç sonu otomatik senkronizasyon
│   ├── scrape_schedule.py     # Fikstür & sonuç toplayıcı
│   ├── fetch_match.py         # Maç verisi çekici
│   ├── parse_match.py         # Ham maç verisi ayrıştırıcı
│   ├── calculate_stats.py     # İstatistik, pasör asist & rotasyon motoru
│   ├── build_embedded_stats.py# Paket veri üretici (embedded_stats.js)
│   ├── server.py              # Yerel geliştirme sunucusu
│   └── run_auto_sync.bat      # Windows maç-sonu takip başlatıcısı
└── .github/workflows/
    └── sync.yml               # GitHub Actions otomatik güncelleme iş akışı
```

## Yerelde Çalıştırma

```powershell
# Yerel sunucuyu başlat (http://localhost:8000)
python scripts/server.py

# Tek seferlik veri senkronizasyonu
python scripts/auto_sync.py
```
