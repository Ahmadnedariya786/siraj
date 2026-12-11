<div align="center">

<img src="branding/siraj-logo.png" alt="Siraj Logo" width="128" height="128" />

# 🌙 Siraj (`سِـرَاج`)
### Your Sacred, Privacy-First Islamic Companion
**Version 3.1.0 • Android (`com.siraj.app`) & Installable Web App (PWA) • 100% Offline Fallback • Zero Trackers**

[![License: GPL-3.0-or-later](https://img.shields.io/badge/License-GPL--3.0--or--later-blue.svg)](LICENSE)
[![Release: v3.1.0](https://img.shields.io/badge/Release-v3.1.0-emerald.svg)](https://github.com/Ahmadnedariya786/siraj/releases/latest)
[![Status: Production Stable](https://img.shields.io/badge/Status-Production%20Stable-gold.svg)](https://github.com/Ahmadnedariya786/siraj)
[![Lint & TypeCheck](https://github.com/Ahmadnedariya786/siraj/actions/workflows/lint-typecheck.yml/badge.svg)](https://github.com/Ahmadnedariya786/siraj/actions/workflows/lint-typecheck.yml)
[![Nightly APK Factory](https://github.com/Ahmadnedariya786/siraj/actions/workflows/nightly-apk.yml/badge.svg)](https://github.com/Ahmadnedariya786/siraj/actions/workflows/nightly-apk.yml)
[![F-Droid Ready](https://img.shields.io/badge/F--Droid-Ready-blue.svg)](metadata/com.siraj.app.yml)
[![Zero Analytics](https://img.shields.io/badge/Privacy-100%25%20Zero%20Trackers-success.svg)](#-privacy-first-architecture--security-lock)

<p align="center">
  <a href="https://github.com/Ahmadnedariya786/siraj/releases/download/nightly/siraj-nightly.apk">
    <img src="https://img.shields.io/badge/📲%20Download%20Latest%20APK-v3.1.0%20(Direct)-D4AF37?style=for-the-badge&logo=android&logoColor=white" alt="Download Latest APK" height="42" />
  </a>
  &nbsp;&nbsp;
  <a href="https://github.com/Ahmadnedariya786/siraj/releases/download/nightly/Siraj-v3.1.0.apk">
    <img src="https://img.shields.io/badge/📦%20Download%20Versioned%20APK-Siraj--v3.1.0.apk-14213D?style=for-the-badge&logo=github&logoColor=white" alt="Download Versioned APK" height="42" />
  </a>
</p>

</div>

---

## 🙏 Attribution

Siraj is a modified fork of Noor Connect by Ubaid ur Rehman ([github.com/theredhacker0345/Noor-connect](https://github.com/theredhacker0345/Noor-connect)), distributed under GPL-3.0.

---

## 📖 Table of Contents

- [🙏 Attribution](#-attribution)

- [🌙 Overview](#-overview)
- [🌐 Official Web App (PWA)](#-official-web-app-pwa)
- [📲 Direct Downloads & Installation](#-direct-downloads--installation)
- [📱 Visual Showcase (v3.0.0 Screenshots)](#-visual-showcase-v300-screenshots)
- [🌟 Flagship Subsystems & Capabilities](#-flagship-subsystems--capabilities)
  - [🕌 Deeniyat-Grade 4-Season Prayer Engine](#-deeniyat-grade-4-season-prayer-engine)
  - [🎨 8 Royal Dark-Luxury Themes & 5 Living Logo Editions](#-8-royal-dark-luxury-themes--5-living-logo-editions)
  - [📱 10 Native Android Home Screen Widgets](#-10-native-android-home-screen-widgets)
  - [🧭 True-North Qibla Finder & Nearby Mosques](#-true-north-qibla-finder--nearby-mosques)
  - [⚖️ Single-Source Qaza Tracker & Fidya Ledger](#-single-source-qaza-tracker--fidya-ledger)
  - [📖 Noble Quran, Audio Suite & Tafsir Explorer](#-noble-quran-audio-suite--tafsir-explorer)
  - [📚 Cloud E-Books Library (5-Volume Tafseer Anwar-ul-Bayan)](#-cloud-e-books-library-5-volume-tafseer-anwar-ul-bayan)
  - [💰 Multi-Currency Shariah Zakat & Nisab Calculator](#-multi-currency-shariah-zakat--nisab-calculator)
  - [🎬 Siraj Clip Studio](#-siraj-clip-studio)
- [🛡️ Privacy-First Architecture & Security Lock](#-privacy-first-architecture--security-lock)
- [🛠️ Building & Development](#-building--development)
- [📜 License & Ummah Dedication](#-license--ummah-dedication)

---

## 🌙 Overview

**Siraj** (`سِـرَاج`, `com.siraj.app`) is a luxury, privacy-first Islamic digital companion crafted for the global Ummah. Built with modern web standards and native Android hardware integrations, it offers **zero UI friction, zero ads, zero trackers, and complete offline capability**.

Unlike conventional commercial Islamic mobile apps that monetize spiritual habits or sell user geolocation data to advertising brokers, Siraj enforces a strict **Zero-Data-Leak guarantee**:
- **Personal Data Never Leaves Your Device**: Prayer times, Quran progress, bookmarks, notes, Tasbeeh sessions, and Zakat records remain in local, encrypted on-device storage.
- **Offline-First Astronomy**: Astronomical prayer calculations and Qibla bearings run 100% locally without requiring internet connectivity.
- **Stealth Owner Protocol**: Protected developer tools and diagnostics remain invisible to normal users, ensuring an uncompromised spiritual environment.

---

## 🌐 Official Web App (PWA)

Siraj ships as a zero-tracker, installable **Progressive Web App (PWA)** alongside the native Android APK:

- **Install Anywhere:** Install from **Chrome / Edge** on Desktop (`Install Siraj`) or **Add to Home Screen** on iOS & Android browsers. *(Live URL: deploy to your Cloudflare Pages project `https://<your-project>.pages.dev` via the setup below.)*
- **Luxury 480px Desktop Shell & Themes:** Centered `480px` mobile-first reading frame on desktop viewports with transparent 8-theme patterns (`0` idle viewport veils) and full **English & Urdu (RTL Nastaliq)** support.
- **21 Spiritual Tools & Offline Shell:** Fast `<= 3 MB` Workbox shell precache, `StorageQuotaCard` breakdown, `150 MB` Web Audio LRU quota (`512 MB` on Android), magic-byte `.jgz` Hadith decompression, and direct PDF download links for all 5 volumes of *Tafseer Anwar-ul-Bayan* (streaming Web PDF reader planned for Phase 2).
- **Web-Aware Deep X-Ray:** Automated **11/11 WEB PASS** diagnostics with the 3 Android-only native hardware checks cleanly reported as `N/A`.

### Android-Only vs Web Fallbacks

| Capability | Native Android APK (`com.siraj.app`) | Official Web App (PWA) |
| :--- | :--- | :--- |
| **Home Screen Widgets** | 10 native Android home-screen widgets | Live interactive Widget Preview + APK download link |
| **Adhan & Prayer Alerts** | Exact native alarms & Doze-safe background Adhan | In-tab Adhan playback + browser Notification alerts |
| **App Updates** | 6-stream parallel OTA APK downloader | Instant Service Worker (`SW`) update toast |
| **Haptic Feedback** | Native Android `Haptics` engine | `navigator.vibrate()` fallback where supported |
| **E-Books (Anwar-ul-Bayan)** | In-app stream & offline IndexedDB PDF reader | Direct browser PDF download links (~150 MB/vol) |

### Deploying on Cloudflare Pages

1. In the **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, select this repository.
2. Set **Build command** to `npm run build` and **Build output directory** to `dist`.
3. *(Optional GitHub Actions CI deploy)* Add repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (and optional variable `CLOUDFLARE_PAGES_PROJECT`, defaulting to `siraj-app`) so [`.github/workflows/deploy-web.yml`](.github/workflows/deploy-web.yml) builds and deploys automatically on `main`. When those secrets are unset, CI skips cleanly with exit `0`.

---

## 📲 Direct Downloads & Installation

| Asset | Target | Size | Direct Link | Checksum |
| :--- | :--- | :--- | :--- | :--- |
| **siraj-nightly.apk** | Android 8.0+ (ARM64 / ARMv7) | ~88 MB | [**Direct Download**](https://github.com/Ahmadnedariya786/siraj/releases/download/nightly/siraj-nightly.apk) | [SHA-256](https://github.com/Ahmadnedariya786/siraj/releases/download/nightly/siraj-nightly.apk.sha256) |
| **Siraj-v3.1.0.apk** | Android 8.0+ (ARM64 / ARMv7) — Official Release | ~88 MB | [**Direct Download**](https://github.com/Ahmadnedariya786/siraj/releases/download/nightly/Siraj-v3.1.0.apk) | [SHA-256](https://github.com/Ahmadnedariya786/siraj/releases/download/nightly/Siraj-v3.1.0.apk.sha256) |
| **version.json** | Fast In-App Auto-Updater Manifest | <1 KB | [View Manifest](https://github.com/Ahmadnedariya786/siraj/releases/download/nightly/version.json) | — |

*(The ~88 MB package bundles the 100% offline Mushaf, 16 Hadith collections, Adhan audio, and 99 Names audio.)*

### Installing the APK on Android
1. Tap **[Download Latest APK](https://github.com/Ahmadnedariya786/siraj/releases/download/nightly/siraj-nightly.apk)** directly on your Android phone.
2. When prompted by your browser, select **Download anyway** and tap **Install**.
3. If this is your first manual APK install, enable *"Allow from this source"* in Android Settings.
4. Siraj includes an in-app 6-stream parallel resumable downloader: future updates can be checked and installed in 1 tap from `Settings > About Siraj` or the Home update banner.

---

## 📱 Visual Showcase (v3.0.0 Screenshots)

Captured directly from the live v3.0.0 production build across the **Royal Themes**:

<table>
  <tr>
    <td align="center" width="33%">
      <img src="assets/screenshots/1_home.png" alt="Home Dashboard (Oxford Gold)" width="100%" />
      <br/>
      <b>Home Dashboard</b>
      <br/>
      <sub>Oxford Gold • Prayer Countdown & Clocks</sub>
    </td>
    <td align="center" width="33%">
      <img src="assets/screenshots/2_quran_hub.png" alt="Quran Hub (Madinah Emerald)" width="100%" />
      <br/>
      <b>Quran Hub & Sunnah</b>
      <br/>
      <sub>Madinah Emerald • 4-Tab Hub & Quick Surahs</sub>
    </td>
    <td align="center" width="33%">
      <img src="assets/screenshots/3_mushaf_tajweed.png" alt="Tajweed Mushaf (Madinah Emerald)" width="100%" />
      <br/>
      <b>Tajweed Mushaf</b>
      <br/>
      <sub>15-Line Uthmani DP Page Layout</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="assets/screenshots/4_zakat_calculator.png" alt="Zakat Calculator (Haramain Noir)" width="100%" />
      <br/>
      <b>Zakat Calculator</b>
      <br/>
      <sub>Haramain Noir • Multi-Currency Nisab Assessment</sub>
    </td>
    <td align="center" width="33%">
      <img src="assets/screenshots/5_tafsir_hadith.png" alt="Tafsir & Hadith (Royal Sapphire)" width="100%" />
      <br/>
      <b>Tafsir & Hadith Hub</b>
      <br/>
      <sub>Royal Sapphire • 25+ Authentic Commentaries</sub>
    </td>
    <td align="center" width="33%">
      <img src="assets/screenshots/6_qibla_compass.png" alt="Qibla Compass (Imperial Violet)" width="100%" />
      <br/>
      <b>True-North Qibla</b>
      <br/>
      <sub>Imperial Violet • Earth Globe & Sun Azimuth</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="assets/screenshots/7_live_makkah.png" alt="Live Haramain (Burgundy Velvet)" width="100%" />
      <br/>
      <b>Live Haramain Streams</b>
      <br/>
      <sub>Burgundy Velvet • 24/7 Makkah & Madinah</sub>
    </td>
    <td align="center" width="33%">
      <img src="assets/screenshots/8_services_hub.png" alt="Services Hub (Desert Scroll)" width="100%" />
      <br/>
      <b>Services Hub</b>
      <br/>
      <sub>Desert Scroll • 21 Integrated Spiritual Tools</sub>
    </td>
    <td align="center" width="33%">
      <img src="assets/screenshots/9_settings_themes.png" alt="Settings & Themes (Oxford Gold)" width="100%" />
      <br/>
      <b>Settings & Theme Engine</b>
      <br/>
      <sub>8 Royal Themes • 5 Living Logos • Stealth Vault</sub>
    </td>
  </tr>
</table>

---

## 🌟 Flagship Subsystems & Capabilities

### 🕌 Deeniyat-Grade 4-Season Prayer Engine
- **Automatic Regional Presets**: Instant configuration for `Karachi 18°/18°`, `Hanafi 2×` shadow ratio (with dual Shafi'i preview), `Dhuhr +5m Zawaal` ihtiyat buffer, `Maghrib +3m Ihtiyat`, and `India Hilal -1d` regional calendar synchronization.
- **Start & End (Qaza) Times**: Precise calculation of prayer expiration windows (e.g., `Asr Ends = Sunset`), warning users in advance of impending Qaza.
- **Live Red Makruh Waqt System**: Instant, real-time warning alerts for the 3 authentic prohibited prayer intervals:
  1. *Sunrise Window* (`Sunrise` to `Sunrise + 15m`)
  2. *Zawaal Window* (`Dhuhr - 10m` to `Dhuhr`)
  3. *Sunset Window* (`Maghrib - 15m` to `Maghrib`)
  Warnings auto-dismiss at `:00s` the second the window concludes.
- **Sunnah & Fasting Windows**: Live tracking of `Khatm Sehri`, `Ishraaq`, `Chaasht (Duha)`, and `Tahajjud (Last 1/6th of Night)`.
- **Monthly Timetable Generator**: Generates beautiful, high-resolution printable timetables and shareable mosque cards.
- **Auto-DND Silent Mode**: Automatically mutes the phone during Jamaat prayer windows to prevent disruptions.

### 🎨 8 Royal Dark-Luxury Themes & 5 Living Logo Editions
- **8 Exquisite Themes**: `Oxford Gold`, `Haramain Noir`, `Imperial Violet`, `Burgundy Velvet`, `Desert Scroll`, `Royal Sapphire`, `Madinah Emerald`, and `Persian Indigo`—all enforced with 17 root CSS tokens and plain CSS fallbacks.
- **8 Adaptive Navigation Bars**: Floating glass, segmented pill, and luxury dock styles with Navbar Style Override settings.
- **5 Theme-Adaptive Living Logo Editions**:
  1. **Edition 1 — Royal Mihrab (Flagship)**: Layered translucent pointed Islamic arch with glowing dome and radiant crescent & flame.
  2. **Edition 2 — Kaaba Orbit**: Minimal isometric Kaaba surrounded by a luminous geometric Tawaf orbital ring and celestial light orb.
  3. **Edition 3 — Haramain Crest**: Layered dual-arch silhouette with twin minaret spires and central crescent.
  4. **Edition 4 — Mamluk Star**: Interlocking 8-point Rub el Hizb architectural star framing a central jewel.
  5. **Edition 5 — Siraj Star**: Luminous central lamp (Fanous) framed within an octagonal star sanctuary.
  *(All logos use pure layered SVG `<linearGradient>` and `<radialGradient>` without any performance-degrading `backdrop-filter` or SVG `drop-shadow`).*
- **Languages**: `English & Urdu (RTL Nastaliq)`.

### 📱 10 Native Android Home Screen Widgets
Fully native Android app widgets optimized for direct-boot awareness, battery conservation, and zero UI stutter:
1. **Siraj • Circular Progress-Arc Clock (`2×2` / `3×2`)**: Canvas-rendered circular prayer arc with native `TextClock`.
2. **Siraj • 6-Prayer Compact Strip (`4×1`)**: Ultra-compact 1-row prayer launcher highlighting the active/next prayer.
3. **Siraj • Next Prayer (`4×2`)**: High-contrast card with Qaza End Time countdown and quick-refresh button.
4. **Siraj • Daily Ayah (`4×2`)**: Localized Arabic Ayah of the day with English/Urdu translation.
5. **Siraj • Daily Hadith (`4×2`)**: Daily Prophetic guidance with narrator, grade, and source citation.
6. **Siraj • Quran Progress & Streak (`4×2`)**: Real-time tracking of daily pages, active streak, and Khatmah percentage.
7. **Siraj • Live Interactive Tasbeeh (`2×2`)**: Direct tap-to-increment dhikr counter with native haptic pulses.
8. **Siraj • Qibla Compass (`4×2`)**: Live Qibla bearing & distance indicator from your home screen.
9. **Siraj • Ramadan Countdown (`4×1`)**: Hijri Ramadan countdown & daily fasting window strip.
10. **Siraj • Daily Asma-ul-Husna (`2×2`)**: Daily Name of Allah with Arabic calligraphy and English/Urdu meaning.

### 🧭 True-North Qibla Finder & Nearby Mosques
- **Sensor Fusion**: Combines accelerometer, magnetometer, and gyroscope readings with NOAA solar azimuth cross-validation and shortest-arc angular smoothing.
- **Great-Circle Earth Globe**: 3D orthographic globe projection displaying true great-circle geodesic curves, flight distance, and heading to Makkah.
- **Auto Nearby Mosque Discovery**: Multi-tier zero-key parallel discovery combining Photon, Overpass, and Nominatim endpoints.
- **Masjid Management**: Add local masjids, configure custom 6-prayer Jamaat schedules, and pin your home masjid to the dashboard.

### ⚖️ Single-Source Qaza Tracker & Fidya Ledger
- **Bidirectional Ledger Synchronization**: Dated prayer logs and aggregate counters stay in 100% sync.
- **Makruh Waqt Guard**: Warns users against making up missed prayers during active Makruh intervals.
- **5-Second Toast Undo**: Immediate revert functionality prevents accidental taps.
- **Qaza-e-Umri Estimator & Daily Finish Planner**: Calculates remaining makeup prayers and projects estimated completion dates.
- **Fidya & Kaffarah Calculator**: Accurate Shariah calculations based on prevailing local wheat and barley market rates.

### 📖 Noble Quran, Audio Suite & Tafsir Explorer
- **Balanced Knuth-Plass Mushaf**: Uniform font scaling across `7L`, `13L`, and `15L` traditional page layouts with anti-orphan word distribution.
- **Synchronous In-Memory Cache**: 6-page memory prefetch sliding window ($N-2$ to $N+4$) delivers instantaneous page flips.
- **47 Authentic Reciters**: Background continuous audio playback with verse-by-verse highlighting.
- **25+ Commentary Editions**: Authentic offline commentaries in English & Urdu (RTL Nastaliq) and Arabic.

### 📚 Cloud E-Books Library (5-Volume Tafseer Anwar-ul-Bayan)
- **Multi-Threaded CDN Downloader**: Download and read the complete 5-Volume *Tafseer Anwar-ul-Bayan* in high fidelity.
- **Offline Byte Cache**: Download once, read forever without internet connectivity.

### 💰 Multi-Currency Shariah Zakat & Nisab Calculator
- **Gold & Silver Nisab Valuation**: Live and manual entry for 24K, 22K, 21K, and 18K gold and silver rates across 30+ global currencies.
- **Comprehensive Asset Coverage**: Cash, bank balances, trade inventory, shares, mutual funds, gold/silver jewelry, and agricultural produce.
- **Official Assessment Certificate**: Instant PDF generation with verification stamps for record-keeping.

### 🎬 Siraj Clip Studio
- **Islamic Reel & Social Card Generator**: Turn Quranic verses and authentic Hadith into viral video reels and social cards.
- **Theme-Synchronized Typography**: Uses the app's active color palette with high-contrast calligraphic rendering.
- **Native Android MediaStore Integration**: Exports directly to device gallery (`Movies/Siraj` and `Pictures/Siraj`).

---

## 🛡️ Privacy-First Architecture & Security Lock

1. **Zero-Tracking Guarantee**:
   - Zero telemetry SDKs, zero third-party trackers, zero Google Analytics.
   - All personal data is stored exclusively in IndexedDB and private SQLite databases on your device.
2. **Stealth 5-Tap Owner Security Vault**:
   - Access developer tools and diagnostics by tapping the **Version 3.1.0** badge 5 times within 3 seconds.
   - Protected by salted SHA-256 zero-knowledge cryptographic verification.
   - Zero plain-text key storage in source code or Git history.
3. **Deep X-Ray Diagnostics Engine**:
   - Built-in 14-point automated health scan covering storage integrity, notification channels, exact alarms, widget sync, and sensors.

---

## 🛠️ Building & Development

### Prerequisites
- Node.js `20.x` or later
- JDK `17` (Temurin recommended)
- Android SDK (`platforms;android-34` or `36`, `build-tools;36.0.0`)
- Gradle `8.x`

### Quick Start
```bash
# 1. Clone repository
git clone https://github.com/Ahmadnedariya786/siraj.git
cd siraj

# 2. Install dependencies
npm ci

# 3. Synchronous typecheck and lint
npm run typecheck
npm run lint

# 4. Build web bundle
npm run build

# 5. Sync native Android project
npx cap sync android

# 6. Build debug APK
cd android
./gradlew assembleDebug
```

---

## 📜 License & Ummah Dedication

Siraj is open-source software licensed under the **GNU General Public License v3.0** (`GPL-3.0-or-later`).

```
Siraj — Your Sacred Islamic Companion
Copyright (C) 2026 Ubaid ur Rehman (Noor Connect)
Copyright (C) 2026 Ahmadnedariya786 (Siraj modifications)

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.
```
