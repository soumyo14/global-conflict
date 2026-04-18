# 🛰️ Crisis Core: Global Threat Monitor

An interactive 3D geospatial dashboard that aggregates live data from NASA, USGS, and OpenWeatherMap to visualize global crises in real-time.

## 🚀 Features
- **3D Visualization:** High-performance globe rendering using `globe.gl`.
- **Live NASA Data:** Active wildfire tracking via EONET API.
- **Seismic Monitoring:** Real-time USGS earthquake data (Magnitude 5.0+).
- **Tactical AQI Engine:** Custom US-EPA algorithm converting raw PM2.5 data into a 0-500 scale.
- **Proximity Alerts:** Browser-based geolocation to calculate the distance to the nearest global threat.
- **Live Intel Feed:** Filtered News API stream with Boolean logic to strip political noise.

## 🛠️ Setup & Installation

### 1. Prerequisites
- Node.js (Vite/React)
- Python 3.9+ (FastAPI)

### 2. API Keys
You will need to create a `.env` file in the `/backend` directory with the following keys:
- `NEWS_API_KEY`: Get from [newsapi.org](https://newsapi.org/)
- `OPENWEATHER_KEY`: Get from [openweathermap.org](https://openweathermap.org/)

### 3. Environment Setup
```env
# /backend/.env
NEWS_API_KEY=your_key_here
OPENWEATHER_KEY=your_key_here
