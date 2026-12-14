@echo off
chcp 65001 >nul
title Sultanlar Ligi - Mac Sonu Otomatik Guncelleme Servisi
echo =======================================================================
echo VODAFONE SULTANLAR LIGI - MAC SONU OTOMATIK GUNCELLEME SERVISI
echo =======================================================================
echo.
echo Bu servis mac saatlerini takip eder; mac basladiktan ~80 dk sonra
echo 5 dakikada bir kontrol ederek mac BITER BITMEZ istatistikleri ceker
echo ve siteyi otomatik olarak gunceller.
echo.
echo Durdurmak icin pencereyi kapatabilir veya Ctrl+C basabilirsiniz.
echo.
cd /d "%~dp0.."
.\.venv\Scripts\python.exe scripts\auto_sync.py --league all --watch --poll 5
pause
