# CHILL MUSIC 🎵

A complete, high-fidelity music streaming web application built with **Next.js 14 (App Router)**, **TypeScript**, and **Tailwind CSS**.

## ✨ Features

- **Music Discovery & Streaming**: Discover trending tracks across languages (Hindi, English, Punjabi, Tamil, Telugu, Bhojpuri, Marathi, Bengali) and genres (Romantic, Dance, Sad, Party, Classical, Rock, Pop, Hip Hop).
- **High-Quality Audio Playback**: Multi-bitrate AAC/MP4 streaming up to **320kbps**.
- **Audio Controls**: Play, pause, seek, volume, repeat (`off`, `all`, `one`), and shuffle.
- **5-Band Equalizer**: Web Audio API `BiquadFilterNode` equalizer (60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz) with presets (*Flat*, *Bass Boost*, *Vocal*, *Treble*, *Pop*, *Rock*, *Lofi*).
- **Sleep Timer**: Automatic playback shutdown after 5m, 15m, 30m, 45m, 60m, or end of track.
- **Listen Together (Synchronous Rooms)**: Realtime multi-user music sync powered by Supabase broadcast channels.
- **Custom Playlists**: Create, edit, and organize personal playlists with instant sharing via URL hash (`/p#...`).
- **Liked Songs / Favorites**: Heart tracks to collect them in your library.
- **Full-featured Search**: Instant lookup for songs, albums, artists, and playlists with `/` keyboard shortcut.
- **Lyrics Modal**: Synchronized song lyrics display.
- **Responsive Design**: Desktop layout with sidebar + mobile bottom navigation with expandable now-playing view.

## 🚀 Getting Started

```bash
# Install dependencies
npm install

# Run the development server
npm run dev

# Or build and run for production
npm run build
npm run start
```

Visit [http://localhost:3000](http://localhost:3000) to start listening!
