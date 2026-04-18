from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import requests
import time
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

app = FastAPI()

# --- CORS ---
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- CACHES ---
CACHE = {"data": None, "timestamp": 0}
CACHE_TTL = 60  

NEWS_CACHE = {
    "all": {"data": None, "timestamp": 0},
    "wildfire": {"data": None, "timestamp": 0},
    "earthquake": {"data": None, "timestamp": 0},
    "war": {"data": None, "timestamp": 0},
    "protest": {"data": None, "timestamp": 0},
    "pollution": {"data": None, "timestamp": 0}
}
NEWS_CACHE_TTL = 60  

NEWS_API_KEY = os.getenv("NEWS_API_KEY")
OPENWEATHER_KEY = os.getenv("OPENWEATHER_KEY")

# --- SAFE COORDINATE EXTRACTOR ---
def extract_coords(event):
    try:
        if event.get("geometry"):
            if event["geometry"][0]["type"] == "Point":
                coords = event["geometry"][0]["coordinates"]
                return coords[1], coords[0]  # lat, lng
    except:
        pass
    return None, None

@app.get("/api/events/all")
def get_all_events():
    global CACHE

    if time.time() - CACHE["timestamp"] < CACHE_TTL and CACHE["data"]:
        return CACHE["data"]

    events = []

    # --- 1. NASA WILDFIRES ---
    try:
        res = requests.get("https://eonet.gsfc.nasa.gov/api/v3/events?category=wildfires&status=open&limit=30", timeout=5)
        if res.status_code == 200:
            for e in res.json().get("events", []):
                lat, lng = extract_coords(e)
                if lat:
                    events.append({
                        "id": e.get("id"),
                        "type": "wildfire",
                        "lat": lat,
                        "lng": lng,
                        "title": e.get("title")
                    })
    except Exception as e:
        print(f"FAILED: NASA Wildfire API - {e}")

    # --- 2. USGS EARTHQUAKES (Filtered to M5.0+) ---
    try:
        usgs_url = "https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&minmagnitude=5.0&limit=15"
        res = requests.get(usgs_url, timeout=5)
        if res.status_code == 200:
            for feat in res.json().get("features", []):
                coords = feat["geometry"]["coordinates"]
                events.append({
                    "id": feat["id"],
                    "type": "earthquake",
                    "lat": coords[1],
                    "lng": coords[0],
                    "mag": feat["properties"]["mag"],
                    "title": feat["properties"]["title"]
                })
    except Exception as e:
        print(f"FAILED: USGS Earthquake API - {e}")

    # --- 3. OPENWEATHER POLLUTION (EPA 0-500 Scale, Filtered > 100) ---
    def calculate_us_aqi(pm25):
        c = float(pm25)
        if c <= 12.0: return round((50 - 0) / (12.0 - 0) * (c - 0) + 0)
        elif c <= 35.4: return round((100 - 51) / (35.4 - 12.1) * (c - 12.1) + 51)
        elif c <= 55.4: return round((150 - 101) / (55.4 - 35.5) * (c - 35.5) + 101)
        elif c <= 150.4: return round((200 - 151) / (150.4 - 55.5) * (c - 55.5) + 151)
        elif c <= 250.4: return round((300 - 201) / (250.4 - 150.5) * (c - 150.5) + 201)
        elif c <= 350.4: return round((400 - 301) / (350.4 - 250.5) * (c - 250.5) + 301)
        else: return min(500, round((500 - 401) / (500.4 - 350.5) * (c - 350.5) + 401))

    try:
        # Massive global city list to ensure we catch active pollution events
        cities = [
            {"name": "New Delhi", "lat": 28.6, "lon": 77.2},
            {"name": "Beijing", "lat": 39.9, "lon": 116.4},
            {"name": "Lahore", "lat": 31.5, "lon": 74.3},
            {"name": "Dhaka", "lat": 23.8, "lon": 90.4},
            {"name": "Jakarta", "lat": -6.2, "lon": 106.8},
            {"name": "Ulaanbaatar", "lat": 47.9, "lon": 106.9},
            {"name": "Mexico City", "lat": 19.4, "lon": -99.1},
            {"name": "Milan", "lat": 45.4, "lon": 9.1},
            {"name": "Los Angeles", "lat": 34.0, "lon": -118.2},
            {"name": "Hanoi", "lat": 21.0, "lon": 105.8},
            {"name": "Cairo", "lat": 30.0, "lon": 31.2},
            {"name": "Santiago", "lat": -33.4, "lon": -70.6},
            {"name": "New York", "lat": 40.7, "lon": -74.0},
            {"name": "London", "lat": 51.5, "lon": -0.1}
        ]
        
        for city in cities:
            poll_url = f"http://api.openweathermap.org/data/2.5/air_pollution?lat={city['lat']}&lon={city['lon']}&appid={OPENWEATHER_KEY}"
            res = requests.get(poll_url, timeout=5)
            
            if res.status_code == 200:
                data = res.json()
                pm25 = data['list'][0]['components']['pm2_5'] 
                aqi = calculate_us_aqi(pm25)
                
                # ✨ THE FILTER: Only show Unhealthy for Sensitive Groups (101+)
                if aqi > 100:
                    events.append({
                        "id": f"pol-{city['name']}",
                        "type": "pollution",
                        "lat": city['lat'],
                        "lng": city['lon'],
                        "aqi": aqi,
                        "title": f"AQI {aqi} - {city['name']}"
                    })
    except Exception as e:
        print(f"FAILED: Pollution API - {e}")

    # --- 4. WAR (Expanded Global Conflict Arcs) ---
    events += [
        {"id": "war-ukraine", "type": "war", "startLat": 48.3, "startLng": 34.6, "endLat": 55.7, "endLng": 37.6, "title": "Ukraine-Russia Front"},
        {"id": "war-middle-east", "type": "war", "startLat": 31.5, "startLng": 34.4, "endLat": 30.0, "endLng": 31.2, "title": "Gaza Crisis Zone"},
        {"id": "war-sudan", "type": "war", "startLat": 12.8, "startLng": 30.1, "endLat": 15.5, "endLng": 32.5, "title": "Sudan Conflict"},
        {"id": "war-syria", "type": "war", "startLat": 34.8, "startLng": 38.9, "endLat": 36.2, "endLng": 37.1, "title": "Syrian Civil War"},
        {"id": "war-myanmar", "type": "war", "startLat": 19.7, "startLng": 96.1, "endLat": 21.9, "endLng": 95.9, "title": "Myanmar Internal Conflict"},
        {"id": "war-sahel", "type": "war", "startLat": 13.5, "startLng": 2.1, "endLat": 14.4, "endLng": -4.0, "title": "Sahel Region Insurgency"}
    ]

    # --- 5. PROTESTS (Expanded Global Unrest) ---
    events += [
        {"id": "pro-paris", "type": "protest", "lat": 48.85, "lng": 2.35, "title": "Civil Unrest: Paris"},
        {"id": "pro-delhi", "type": "protest", "lat": 28.61, "lng": 77.20, "title": "Farmers Protest: New Delhi"},
        {"id": "pro-tokyo", "type": "protest", "lat": 35.67, "lng": 139.65, "title": "Economic Protest: Tokyo"},
        {"id": "pro-london", "type": "protest", "lat": 51.50, "lng": -0.12, "title": "Climate March: London"},
        {"id": "pro-buenos", "type": "protest", "lat": -34.60, "lng": -58.38, "title": "Labor Strike: Buenos Aires"},
        {"id": "pro-nairobi", "type": "protest", "lat": -1.29, "lng": 36.82, "title": "Tax Protests: Nairobi"},
        {"id": "pro-seoul", "type": "protest", "lat": 37.56, "lng": 126.97, "title": "Political Rally: Seoul"},
        {"id": "pro-caracas", "type": "protest", "lat": 10.48, "lng": -66.90, "title": "Election Unrest: Caracas"}
    ]

    result = {"events": events}
    CACHE = {"data": result, "timestamp": time.time()}
    return result

@app.get("/api/news")
def get_news(filter_type: str = "all"):
    global NEWS_CACHE
    if filter_type not in NEWS_CACHE: filter_type = "all"
    
    current_time = time.time()
    if current_time - NEWS_CACHE[filter_type]["timestamp"] < NEWS_CACHE_TTL and NEWS_CACHE[filter_type]["data"]:
        return NEWS_CACHE[filter_type]["data"]

    query_map = {
        "all": '("natural disaster" OR "military conflict" OR "civil unrest" OR "wildfire" OR "earthquake")',
        "wildfire": '("wildfire" OR "forest fire" OR "bushfire") AND ("evacuation" OR "burn" OR "acres")',
        "earthquake": '("earthquake" OR "seismic" OR "tsunami") AND ("magnitude" OR "epicenter" OR "tremor") NOT (political OR election OR campaign)',
        "war": '("war" OR "military" OR "missiles") AND ("troops" OR "strike" OR "conflict") NOT (movie OR film OR review)',
        "protest": '("protest" OR "riot" OR "civil unrest") AND ("demonstrators" OR "police" OR "march" OR "strike")',
        "pollution": '("air quality" OR "smog" OR "AQI" OR "toxic emissions") AND ("pollution" OR "health" OR "hazard")'
    }
    
    search_query = query_map.get(filter_type, query_map["all"])
    url = f"https://newsapi.org/v2/everything?q={search_query}&sortBy=publishedAt&language=en&pageSize=15&apiKey={NEWS_API_KEY}"

    try:
        res = requests.get(url, timeout=5)
        res.raise_for_status()
        articles = []
        for article in res.json().get("articles", []):
            if article.get("title"):
                articles.append({
                    "title": article.get("title"),
                    "source": article.get("source", {}).get("name"),
                    "url": article.get("url"),
                    "date": article.get("publishedAt")
                })
        result = {"news": articles}
        NEWS_CACHE[filter_type] = {"data": result, "timestamp": current_time}
        return result
    except Exception as e:
        print(f"FAILED: News API ({filter_type}) - {e}")
        return {"news": []}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)