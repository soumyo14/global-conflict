import React, { useEffect, useRef, useState } from 'react';
import Globe from 'globe.gl';

// --- MATH HELPER: Calculates distance between two coordinates in miles ---
const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 3958.8; // Earth radius in miles
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const App = () => {
  const globeRef = useRef();
  const globeInstance = useRef();
  
  const [activeFilter, setActiveFilter] = useState('all');
  const [allEvents, setAllEvents] = useState([]);
  const [news, setNews] = useState([]);
  
  // --- NEW STATE FOR PROXIMITY ALERTS ---
  const [userLocation, setUserLocation] = useState(null);
  const [nearestThreat, setNearestThreat] = useState(null);

  // --- GET USER LOCATION ON LOAD ---
  useEffect(() => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setUserLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude
          });
        },
        (error) => console.warn("Location access denied or unavailable.")
      );
    }
  }, []);

  // --- CALCULATE NEAREST THREAT ---
  useEffect(() => {
    if (userLocation && allEvents.length > 0) {
      let closest = null;
      let minDistance = Infinity;

      allEvents.forEach(e => {
        // Wars use startLat, everything else uses lat
        const eLat = e.lat || e.startLat;
        const eLng = e.lng || e.startLng;

        if (eLat && eLng) {
          const dist = calculateDistance(userLocation.lat, userLocation.lng, eLat, eLng);
          if (dist < minDistance) {
            minDistance = dist;
            closest = { ...e, distance: Math.round(dist) };
          }
        }
      });
      setNearestThreat(closest);
    }
  }, [userLocation, allEvents]);

  // --- CAMERA FLY-TO LOGIC ---
  const handleEventClick = (event) => {
    if (globeInstance.current) {
      const targetLat = event.lat || event.startLat;
      const targetLng = event.lng || event.startLng;
      globeInstance.current.pointOfView({ lat: targetLat, lng: targetLng, altitude: 0.8 }, 1200);
    }
  };

  // --- INIT GLOBE ---
  useEffect(() => {
    if (!globeInstance.current && globeRef.current) {
      let hoverD = null; 
      let hoverPoint = null; 

      const world = Globe()(globeRef.current)
        .globeImageUrl('//unpkg.com/three-globe/example/img/earth-night.jpg')
        .backgroundImageUrl('//unpkg.com/three-globe/example/img/night-sky.png')

        // 🔥 POINTS
        .pointsMerge(false)
        .pointAltitude(d => {
          if (d.type === 'wildfire') return 0.25; 
          // Keep the AQI height math! Worse air = taller green pillar
          if (d.type === 'pollution') return d.aqi ? d.aqi * 0.0015 : 0.15; 
          if (d.type === 'earthquake') return 0.01; 
          if (d.type === 'protest') return 0.20;
          return 0.05;
        })
        .pointRadius(d => {
          if (d.type === 'wildfire') return 0.4;
          if (d.type === 'protest') return 0.35; 
          if (d.type === 'pollution') return 0.35;
          if (d.type === 'earthquake') return 0.15; 
          return 0.2;
        })
        .pointColor(d => {
          if (d.type === 'wildfire') return '#ff3300';
          if (d.type === 'protest') return '#ffff00';
          if (d.type === 'earthquake') return '#ffffff'; 
          // FIXED: Force Pollution to always be green so it doesn't look like a Protest
          if (d.type === 'pollution') return '#00ff00'; 
          return '#ffffff';
        })
        .pointLabel(d => {
          let bColor = '#00ff00';
          if (d.type === 'wildfire') bColor = '#ff3300';
          if (d.type === 'protest') bColor = '#ffff00';
          if (d.type === 'earthquake') bColor = '#00ffff'; 
          if (d.type === 'pollution') bColor = '#00ff00';

          return `
            <div style="background: rgba(0,0,0,0.9); border-left: 4px solid ${bColor}; padding: 8px 12px; border-radius: 4px; color: white; font-family: monospace; box-shadow: 0 4px 10px rgba(0,0,0,0.5);">
              <div style="font-size: 10px; color: #aaa; text-transform: uppercase;">${d.type}</div>
              <b style="color: white; font-size: 13px;">${d.title}</b>
            </div>
          `;
        })
        .onPointHover(point => hoverPoint = point)

        // 🌊 OCEAN LABELS
        .labelsData([
          { lat: 10, lng: -160, text: 'PACIFIC OCEAN' },
          { lat: 10, lng: -40, text: 'ATLANTIC OCEAN' },
          { lat: -20, lng: 80, text: 'INDIAN OCEAN' },
          { lat: -60, lng: 0, text: 'SOUTHERN OCEAN' },
          { lat: 80, lng: 0, text: 'ARCTIC OCEAN' }
        ])
        .labelLat(d => d.lat)
        .labelLng(d => d.lng)
        .labelText(d => d.text)
        .labelSize(1.5)
        .labelDotRadius(0)
        .labelColor(() => 'rgba(0, 255, 255, 0.2)')
        .labelResolution(2)

        // ⭕ EARTHQUAKE RINGS
        .ringColor(() => '#00ffff')
        .ringMaxRadius(d => d.mag ? d.mag * 1.2 : 4)
        .ringPropagationSpeed(d => d.mag ? d.mag * 0.3 : 0.8)
        .ringRepeatPeriod(1200)

        // 🚀 WAR ARCS
        .arcColor(() => ['rgba(255, 0, 0, 0.1)', '#ff0000']) 
        .arcDashLength(0.5)
        .arcDashGap(0.1) 
        .arcDashInitialGap(() => Math.random())
        .arcDashAnimateTime(1500) 
        .arcAltitude(0.2) 
        .arcStroke(0.6)
        .arcLabel(d => `
          <div style="background: rgba(0,0,0,0.9); border-left: 4px solid #ff0000; padding: 8px 12px; border-radius: 4px; color: white; font-family: monospace;">
            <div style="font-size: 10px; color: #ff3300; text-transform: uppercase;">ACTIVE CONFLICT</div>
            <b style="color: white; font-size: 13px;">${d.title}</b>
          </div>
        `)
        
        // ✨ INTERACTIVITY
        .onPointClick(handleEventClick)
        .onArcClick(handleEventClick)

        // 🌍 COUNTRY BORDERS
        .polygonCapColor(d => d === hoverD ? 'rgba(0, 255, 255, 0.3)' : 'rgba(255,255,255,0.04)')
        .polygonSideColor(() => 'rgba(255,255,255,0.08)')
        .polygonAltitude(d => d === hoverD ? 0.05 : 0.01)
        .polygonsTransitionDuration(300)
        .onPolygonHover(polygon => {
          hoverD = polygon;
          world.polygonCapColor(world.polygonCapColor()).polygonAltitude(world.polygonAltitude());
        })
        .polygonLabel(({ properties: d }) => {
          if (hoverPoint) return ''; 
          return `
          <div style="background: rgba(0,0,0,0.9); border: 1px solid #00ffff; padding: 8px; border-radius: 4px; color: white; font-family: monospace;">
            <b style="color: #00ffff;">${d.ADMIN}</b>
          </div>
        `});

      globeInstance.current = world;

      fetch('https://raw.githubusercontent.com/vasturiano/globe.gl/master/example/datasets/ne_110m_admin_0_countries.geojson')
        .then(res => res.json())
        .then(data => world.polygonsData(data.features));
    }
  }, []);

  // --- DATA FETCHING ---
  useEffect(() => {
    fetch('http://localhost:8000/api/events/all')
      .then(res => res.json())
      .then(data => {
        if (!data.events) return;
        const processedEvents = data.events.map(e => {
          if (['protest', 'pollution', 'wildfire'].includes(e.type)) {
            return {
              ...e,
              lat: e.lat + (Math.random() - 0.5) * 0.8,
              lng: e.lng + (Math.random() - 0.5) * 0.8
            };
          }
          return e;
        });
        setAllEvents(processedEvents);
      })
      .catch(err => console.error("Event fetch error:", err));
  }, []);

  useEffect(() => {
    setNews([]);
    fetch(`http://localhost:8000/api/news?filter_type=${activeFilter}`)
      .then(res => res.json())
      .then(data => setNews(data.news || []))
      .catch(err => console.error("News fetch error:", err));
  }, [activeFilter]);

  // --- UPDATE VISUALS ---
  useEffect(() => {
    if (!globeInstance.current) return;
    const filtered = allEvents.filter(e => activeFilter === 'all' || e.type === activeFilter);
    globeInstance.current.pointsData(filtered.filter(e => ['wildfire', 'protest', 'pollution', 'earthquake'].includes(e.type)));
    globeInstance.current.ringsData(filtered.filter(e => e.type === 'earthquake'));
    globeInstance.current.arcsData(filtered.filter(e => e.type === 'war'));
  }, [allEvents, activeFilter]);

  const filteredCount = allEvents.filter(e => activeFilter === 'all' || e.type === activeFilter).length;

  return (
    <div style={{ width: '100vw', height: '100vh', background: 'black', overflow: 'hidden', position: 'relative', fontFamily: 'monospace' }}>
      
      {/* 🛰️ HUD CRISIS SUMMARY (TOP CENTER) */}
      <div style={{
        position: 'absolute', top: 30, left: '50%', transform: 'translateX(-50%)',
        zIndex: 20, textAlign: 'center', pointerEvents: 'none'
      }}>
        <div style={{
          background: 'rgba(0, 0, 0, 0.75)', padding: '12px 40px', borderRadius: '8px',
          border: '1px solid #ff3300', backdropFilter: 'blur(10px)',
          boxShadow: '0 0 20px rgba(255, 51, 0, 0.2)'
        }}>
          <div style={{ color: '#ff3300', fontSize: '11px', fontWeight: 'bold', letterSpacing: '3px' }}>
            <span className="blink">●</span> EMERGENCY BROADCAST
          </div>
          <div style={{ color: 'white', fontSize: '28px', fontWeight: '900', marginTop: '4px' }}>
            {filteredCount} ACTIVE THREATS
          </div>
        </div>
      </div>

      {/* 🌍 GLOBE */}
      <div ref={globeRef} style={{ width: '100%', height: '100%' }} />

      {/* 🎛 FILTER PANEL */}
      <div style={{ position: 'absolute', top: 20, left: 20, zIndex: 10, background: 'rgba(0,0,0,0.8)', padding: 15, borderRadius: 8, border: '1px solid #333' }}>
        <h3 style={{ color: '#00ffff', margin: '0 0 15px 0' }}>CRISIS CORE</h3>
        {['all','wildfire','earthquake','war','protest','pollution'].map(f => (
          <button key={f} onClick={() => setActiveFilter(f)} style={{
            display: 'block', margin: '5px 0', padding: '10px', width: '100%',
            background: activeFilter === f ? '#00ffff' : '#111',
            color: activeFilter === f ? '#000' : '#fff', border: 'none', cursor: 'pointer', textAlign: 'left', fontWeight: 'bold', transition: '0.2s'
          }}>{f.toUpperCase()}</button>
        ))}
      </div>

      {/* 📰 NEWS FEED */}
      <div style={{ position: 'absolute', top: 20, right: 20, zIndex: 10, background: 'rgba(0,0,0,0.8)', padding: 15, borderRadius: 8, width: '300px', maxHeight: '70vh', overflowY: 'auto', border: '1px solid #333' }}>
        <h4 style={{ color: '#00ffff', borderBottom: '1px solid #333', paddingBottom: 10 }}>LIVE INTEL: {activeFilter.toUpperCase()}</h4>
        {news.map((n, i) => (
          <div key={i} style={{ marginBottom: 15 }}>
            <a href={n.url} target="_blank" rel="noopener noreferrer" style={{ color: 'white', textDecoration: 'none', fontSize: '13px', fontWeight: 'bold' }}>{n.title}</a>
            <div style={{ fontSize: '10px', color: '#888', marginTop: '4px' }}>{n.source} | {new Date(n.date).toLocaleDateString()}</div>
          </div>
        ))}
      </div>

      {/* 🚨 PROXIMITY ALERT NOTIFICATION (BOTTOM CENTER) */}
      {nearestThreat && (
        <div style={{
          position: 'absolute', bottom: 30, left: '50%', transform: 'translateX(-50%)',
          zIndex: 20, background: nearestThreat.distance < 500 ? 'rgba(255, 0, 0, 0.85)' : 'rgba(0, 0, 0, 0.85)',
          padding: '10px 25px', borderRadius: '50px', border: `1px solid ${nearestThreat.distance < 500 ? '#ff9999' : '#00ffff'}`,
          backdropFilter: 'blur(10px)', boxShadow: '0 0 15px rgba(0, 0, 0, 0.5)',
          display: 'flex', alignItems: 'center', gap: '15px', cursor: 'pointer'
        }}
        onClick={() => handleEventClick(nearestThreat)} 
        >
          <div style={{ color: 'white', fontSize: '14px', fontWeight: 'bold', textTransform: 'uppercase' }}>
            LOCAL ALERT
          </div>
          <div style={{ height: '20px', width: '1px', background: 'rgba(255,255,255,0.3)' }}></div>
          <div style={{ color: '#ddd', fontSize: '12px' }}>
            Nearest Threat: <b style={{ color: 'white' }}>{nearestThreat.title}</b> ({nearestThreat.distance} mi away)
          </div>
        </div>
      )}

      {/* 📊 LEGEND */}
      <div style={{ position: 'absolute', bottom: 20, left: 20, background: 'rgba(0,0,0,0.8)', padding: 10, borderRadius: 8, fontSize: '10px', color: '#aaa', border: '1px solid #333' }}>
        <b>SYSTEM LEGEND:</b> 🔥 Fire | ⭕ Seismic | 🚀 Arc | 🟡 Unrest | 🟢 AQI
      </div>

      <style>{`
        @keyframes blinker { 50% { opacity: 0; } }
        .blink { animation: blinker 1.5s linear infinite; margin-right: 5px; color: #ff3300; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-thumb { background: #333; }
      `}</style>
    </div>
  );
};

export default App;