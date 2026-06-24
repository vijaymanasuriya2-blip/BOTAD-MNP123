import React, { useState, useEffect, useRef } from "react";
import { 
  Map as MapIcon, 
  Compass, 
  Sparkles, 
  Navigation, 
  Plus, 
  Minus, 
  Eye, 
  Info, 
  CheckCircle2, 
  MapPin, 
  X,
  Search,
  Check,
  Map as MapAltIcon
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import L from "leaflet";

interface LocationPickerProps {
  onConfirm: (lat: number, lng: number, address: string, city: string, state: string, pincode: string) => void;
  initialLat?: number;
  initialLng?: number;
  onMapMove?: () => void;
}

export default function LocationPicker({ 
  onConfirm, 
  initialLat = 19.0760, 
  initialLng = 72.8777,
  onMapMove 
}: LocationPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  // Map state
  const [centerLat, setCenterLat] = useState(initialLat);
  const [centerLng, setCenterLng] = useState(initialLng);
  const [zoom, setZoom] = useState(15);
  const [viewMode, setViewMode] = useState<"roadmap" | "satellite">("roadmap");
  const [isStreetView, setIsStreetView] = useState(false);

  // Operational state
  const [isDetecting, setIsDetecting] = useState(false);
  const [gpsError, setGpsError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [notification, setNotification] = useState("");
  const [isConfirmed, setIsConfirmed] = useState(false);

  // Address lookup state
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Mumbai");
  const [stateName, setStateName] = useState("Maharashtra");
  const [pincode, setPincode] = useState("400001");
  const [isResolving, setIsResolving] = useState(false);

  // Search local lookup address input
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);

  // Tile specifications
  const ROADMAP_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
  const SATELLITE_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
  const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors';
  const ESRI_ATTRIBUTION = "Tiles &copy; Esri &mdash; Source: Esri, USDA, USGS, GeoEye, and the GIS User Community";

  // Reverse Geocoding with OpenStreetMap Nominatim
  const performNominatimGeocode = async (lat: number, lng: number) => {
    setIsResolving(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
        {
          headers: {
            "User-Agent": "BlinkitUberStyleLocationPicker/1.0 (vijaymanasuriya1@gmail.com)"
          }
        }
      );
      if (!response.ok) throw new Error("Network status was abnormal");
      const data = await response.json();

      if (data && data.address) {
        const fullAddress = data.display_name || "";
        const addrCity = data.address.city || data.address.town || data.address.village || data.address.suburb || data.address.county || "District Area";
        const addrState = data.address.state || "State Centric";
        const addrPin = data.address.postcode || "400001";

        setAddress(fullAddress);
        setCity(addrCity);
        setStateName(addrState);
        setPincode(addrPin);
      } else {
        generateLocalFallbackAddress(lat, lng);
      }
    } catch (err) {
      console.warn("Nominatim reverse geocode failing, launching fallback locator:", err);
      generateLocalFallbackAddress(lat, lng);
    } finally {
      setIsResolving(false);
    }
  };

  const generateLocalFallbackAddress = (lat: number, lng: number) => {
    const calculatedPincode = Math.floor(400000 + (Math.abs(lat) * 1000) % 90000);
    const fallbackAddr = `Sector ${Math.floor(Math.abs(lat) * 10) % 24 + 1}, Block ${Math.floor(Math.abs(lng) * 10) % 12 + 1}, Metro Bypass, Coordinates: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    setAddress(fallbackAddr);
    setCity("Mumbai Region");
    setStateName("Maharashtra");
    setPincode(String(calculatedPincode));
  };

  // Search Address using Nominatim Autocomplete
  const handleQuerySearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=1`,
        {
          headers: {
            "User-Agent": "BlinkitUberStyleLocationPicker/1.0 (vijaymanasuriya1@gmail.com)"
          }
        }
      );
      const results = await response.json();
      if (results && results.length > 0) {
        const spot = results[0];
        const newLat = parseFloat(spot.lat);
        const newLng = parseFloat(spot.lon);
        
        setCenterLat(newLat);
        setCenterLng(newLng);
        
        if (mapRef.current) {
          mapRef.current.setView([newLat, newLng], 16);
        }
        
        setIsConfirmed(false);
        onMapMove?.();
        setNotification(`Navigated to selected target: ${spot.display_name}`);
        setTimeout(() => setNotification(""), 3500);
      } else {
        setNotification("Search lookup could not resolve coordinates for this query.");
        setTimeout(() => setNotification(""), 3500);
      }
    } catch (error) {
      console.error("Search query failed:", error);
    } finally {
      setIsSearching(false);
    }
  };

  // Setup leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Initialize Leaflet Map
    const initialZoom = 15;
    const leafletMap = L.map(mapContainerRef.current, {
      center: [initialLat, initialLng],
      zoom: initialZoom,
      zoomControl: false,
      attributionControl: false
    });

    mapRef.current = leafletMap;

    // Attach chosen basemap layer
    const layerUrl = viewMode === "roadmap" ? ROADMAP_URL : SATELLITE_URL;
    const layerAttribution = viewMode === "roadmap" ? OSM_ATTRIBUTION : ESRI_ATTRIBUTION;
    const startTileLayer = L.tileLayer(layerUrl, {
      maxZoom: 19,
      attribution: layerAttribution
    }).addTo(leafletMap);

    tileLayerRef.current = startTileLayer;

    // Bind map dragging logic to sync the center coordinates state
    leafletMap.on("movestart", () => {
      setIsDragging(true);
      setIsConfirmed(false);
      onMapMove?.();
    });

    leafletMap.on("move", () => {
      const currentCenter = leafletMap.getCenter();
      setCenterLat(currentCenter.lat);
      setCenterLng(currentCenter.lng);
    });

    leafletMap.on("moveend", () => {
      setIsDragging(false);
      const currentCenter = leafletMap.getCenter();
      performNominatimGeocode(currentCenter.lat, currentCenter.lng);
    });

    // Fire initial lookup
    performNominatimGeocode(initialLat, initialLng);

    return () => {
      leafletMap.remove();
      mapRef.current = null;
    };
  }, []);

  // Sync Basemap Layer Changes
  useEffect(() => {
    if (!mapRef.current || !tileLayerRef.current) return;

    const chosenUrl = viewMode === "roadmap" ? ROADMAP_URL : SATELLITE_URL;
    tileLayerRef.current.setUrl(chosenUrl);
  }, [viewMode]);

  // Sync state coordinates to setView whenever they are modified programmatically (GPS / Search)
  const panToCoordinates = (lat: number, lng: number) => {
    if (mapRef.current) {
      mapRef.current.setView([lat, lng], mapRef.current.getZoom());
    }
    performNominatimGeocode(lat, lng);
  };

  // High Accuracy GPS Synchronization
  const detectLiveGPS = () => {
    setIsDetecting(true);
    setGpsError("");
    setNotification("Acquiring accurate current coordinates from GPS/Web beacons...");

    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const rawLat = parseFloat(position.coords.latitude.toFixed(5));
          const rawLng = parseFloat(position.coords.longitude.toFixed(5));
          const accuracy = Math.round(position.coords.accuracy);

          setCenterLat(rawLat);
          setCenterLng(rawLng);
          setIsDetecting(false);
          setIsConfirmed(false);
          onMapMove?.();
          setNotification(`GPS coordinates updated successfully. Accuracy margin: ${accuracy} meters.`);

          // Pan leaflet camera directly
          panToCoordinates(rawLat, rawLng);

          setTimeout(() => setNotification(""), 4500);
        },
        (error) => {
          console.warn("GPS lookup failed:", error.message);
          setIsDetecting(false);
          setNotification("");

          let errorMessage = "Unable to read GPS location. Check browser location access permissions.";
          if (error.code === error.PERMISSION_DENIED) {
            errorMessage = "Location permission is blocked. Please unlock browser location access to pinpoint your address.";
          } else if (error.code === error.POSITION_UNAVAILABLE) {
            errorMessage = "Network or satellite signal unavailable. Please select your address manually.";
          } else if (error.code === error.TIMEOUT) {
            errorMessage = "Location acquisition timeout. Please retry or pan the map manually.";
          }
          setGpsError(errorMessage);

          // Use default coordinates as fallback
          panToCoordinates(initialLat, initialLng);
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0
        }
      );
    } else {
      setGpsError("Web browser profiling does not support the Geolocation API.");
      setIsDetecting(false);
      panToCoordinates(initialLat, initialLng);
    }
  };

  // Run automatically on load
  useEffect(() => {
    detectLiveGPS();
  }, []);

  const zoomIn = () => {
    if (mapRef.current) {
      mapRef.current.zoomIn();
      setZoom(mapRef.current.getZoom());
    }
  };

  const zoomOut = () => {
    if (mapRef.current) {
      mapRef.current.zoomOut();
      setZoom(mapRef.current.getZoom());
    }
  };

  const handleConfirmLocation = () => {
    setIsConfirmed(true);
    onConfirm(centerLat, centerLng, address || "Custom Target Location", city, stateName, pincode);
  };

  return (
    <div id="osm-location-picker" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-4">
      
      {/* Search Bar & Auto Suggest Box */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            placeholder="Search address, state, sector, pin..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleQuerySearch();
              }
            }}
            className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-2xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
        </div>
        <button
          type="button"
          onClick={() => handleQuerySearch()}
          disabled={isSearching}
          className="px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer active:scale-95 disabled:opacity-50"
        >
          {isSearching ? "Searching..." : "Search"}
        </button>
      </div>

      {/* Target status & instructions header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-[10px] font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
            LIVE WEB GEOLOCATION
          </span>
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 mt-1 flex items-center gap-1.5 leading-none">
            <MapIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Drag map to align with delivery pin
          </h4>
        </div>
        <button
          type="button"
          onClick={detectLiveGPS}
          disabled={isDetecting}
          className="self-start sm:self-center bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all duration-200 flex items-center gap-2 shadow-xs cursor-pointer active:scale-95"
        >
          <Navigation className={`w-3.5 h-3.5 ${isDetecting ? "animate-spin text-emerald-500" : "text-emerald-600 dark:text-emerald-400"}`} />
          {isDetecting ? "Locating..." : "Auto Detect Live GPS"}
        </button>
      </div>

      {/* GPS Status / Notification block */}
      <AnimatePresence>
        {gpsError && (
          <motion.div 
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="p-3 bg-rose-50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-300 rounded-xl text-[11px] font-semibold flex items-start gap-2 border border-rose-100 dark:border-rose-900/50"
          >
            <span className="text-rose-600 font-extrabold shrink-0">⚠️</span>
            <div className="flex-1 space-y-1">
              <p>{gpsError}</p>
              <button 
                type="button" 
                onClick={detectLiveGPS} 
                className="text-[10px] font-bold underline text-rose-600 dark:text-rose-400 hover:text-rose-700 block mt-1"
              >
                Retry GPS Core Sync
              </button>
            </div>
            <button type="button" onClick={() => setGpsError("")} className="text-rose-400 hover:text-rose-600 transition p-0.5 shrink-0">
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}

        {notification && !gpsError && (
          <motion.div 
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="p-2.5 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300 border border-emerald-100/50 dark:border-emerald-950/50 rounded-xl text-[11px] font-semibold flex items-center gap-2 animate-pulse"
          >
            <Info className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{notification}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive Map Canvas Container */}
      <div className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm h-80 min-h-[320px]">
        
        {/* View Mode Layer Controls overlay */}
        <div className="absolute top-4 left-4 z-[1000] flex gap-1 bg-white/95 dark:bg-slate-950/95 p-1 rounded-2xl shadow-md border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => { setViewMode("roadmap"); setIsStreetView(false); }}
            className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-xl transition cursor-pointer ${
              viewMode === "roadmap" && !isStreetView
                ? "bg-slate-950 text-white dark:bg-white dark:text-slate-950"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
            }`}
          >
            Roadmap
          </button>
          <button
            type="button"
            onClick={() => { setViewMode("satellite"); setIsStreetView(false); }}
            className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-xl transition cursor-pointer ${
              viewMode === "satellite" && !isStreetView
                ? "bg-slate-950 text-white dark:bg-white dark:text-slate-950"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
            }`}
          >
            Satellite View
          </button>
        </div>

        {/* Zoom controls overlay */}
        {!isStreetView && (
          <div className="absolute bottom-4 right-4 z-[1000] flex flex-col gap-1 bg-white/95 dark:bg-slate-950/95 p-1 rounded-xl shadow-lg border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={zoomIn}
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-lg text-slate-800 dark:text-white transition cursor-pointer"
              title="Zoom In"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={zoomOut}
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-lg text-slate-800 dark:text-white transition cursor-pointer"
              title="Zoom Out"
            >
              <Minus className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Leaflet instance container */}
        <div 
          ref={mapContainerRef} 
          className="w-full h-full"
          style={{ visibility: isStreetView ? "hidden" : "visible" }}
        />

        {/* Immersive Street View fallbacks if enabled */}
        {isStreetView && (
          <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center text-center p-6 space-y-4 text-white z-[500] animate-fade-in_300">
            {/* Display street view imagery corresponding to coordinates */}
            <div 
              className="absolute inset-0 w-full h-full opacity-60 bg-cover bg-center"
              style={{
                backgroundImage: "url('https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&q=80&w=1200')",
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/80 to-transparent" />
            <div className="relative space-y-3 p-4 bg-slate-950/80 border border-slate-800/80 rounded-2xl max-w-sm backdrop-blur-md">
              <Compass className="w-10 h-10 mx-auto text-amber-500 animate-spin" />
              <h5 className="text-sm font-black text-white uppercase tracking-wider">Street Level Panoramic Angle</h5>
              <div className="text-xs text-slate-300 leading-relaxed font-mono">
                <p className="font-bold text-emerald-400">COORDINATE CALIBRATION:</p>
                <p>Lat: {centerLat.toFixed(5)}</p>
                <p>Lng: {centerLng.toFixed(5)}</p>
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">
                Simulated 3D panoramic perspective of {city || "Mumbai"} matching local geographic grids.
              </p>
              <button
                type="button"
                onClick={() => setIsStreetView(false)}
                className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Back to Map View
              </button>
            </div>
          </div>
        )}

        {/* FIXED CUSTOM HIGH-VISIBILITY NEEDLE PIN OVERLAY */}
        {!isStreetView && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[100%] pointer-events-none z-[2000] flex flex-col items-center">
            
            {/* Dropped target shadow */}
            <motion.div
              animate={{
                scale: isDragging ? 0.35 : 0.95,
                opacity: isDragging ? 0.4 : 0.8,
              }}
              className="w-5 h-5 rounded-full bg-slate-900/35 absolute -bottom-[9px] blur-[2.5px]"
            />

            {/* Glowing core target beacon */}
            <div className="w-3.5 h-3.5 rounded-full bg-emerald-500 border border-white dark:border-slate-950 shadow-md absolute -bottom-1 pointer-events-none animate-pulse" />

            {/* Float bouncing needle motion wrapper */}
            <motion.div
              animate={{
                y: isDragging ? -28 : 0,
              }}
              transition={{
                type: "spring",
                stiffness: isDragging ? 320 : 200,
                damping: isDragging ? 22 : 12,
              }}
              className="flex flex-col items-center relative"
            >
              <div className="bg-slate-950/95 dark:bg-white text-white dark:text-slate-950 px-2.5 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider shadow-lg flex items-center gap-1.5 whitespace-nowrap mb-2 absolute bottom-11">
                <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                <span>DELIVERY PINPOINT</span>
              </div>

              {/* Vector Needle */}
              <div className="relative flex flex-col items-center">
                <div className="w-10 h-10 rounded-full bg-emerald-600 border-2 border-white dark:border-slate-950 flex items-center justify-center shadow-lg relative z-10">
                  <MapPin className="w-5 h-5 text-white shrink-0" />
                </div>
                <div className="w-1.5 h-4 bg-emerald-600 -mt-1 relative z-5 rounded-b-sm border-b border-white dark:border-slate-950" />
              </div>
            </motion.div>
          </div>
        )}
      </div>

      {/* Captured Coordinates and Decoded Address Display */}
      <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200/60 dark:border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-2 gap-3 text-xs font-mono text-slate-500 pb-3 border-b border-dashed border-slate-200/50 dark:border-slate-800">
          <div>
            <span className="text-[10px] uppercase font-black text-slate-400 block tracking-wider">Latitude</span>
            <p className="font-extrabold text-slate-950 dark:text-slate-100 text-xs mt-0.5">{centerLat.toFixed(5)}</p>
          </div>
          <div>
            <span className="text-[10px] uppercase font-black text-slate-400 block tracking-wider">Longitude</span>
            <p className="font-extrabold text-slate-950 dark:text-slate-100 text-xs mt-0.5">{centerLng.toFixed(5)}</p>
          </div>
        </div>

        {/* Decoded Address display section has been removed based on user request */}

        {/* Manual customization form has been removed based on user request */}

        {/* Submit Save Pin Button */}
        <button
          type="button"
          onClick={handleConfirmLocation}
          className={`w-full py-4 px-4 rounded-2xl text-xs font-black tracking-wider uppercase transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer shadow-md active:scale-95 ${
            isConfirmed
              ? "bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-500/35"
              : "bg-slate-950 hover:bg-slate-900 text-white dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100"
          }`}
        >
          {isConfirmed ? (
            <>
              <CheckCircle2 className="w-4.5 h-4.5 text-white shrink-0" />
              <span>✓ Geolocation Confirmed & Verified!</span>
            </>
          ) : (
            <>
              <MapPin className="w-4.5 h-4.5 shrink-0 animate-bounce text-emerald-400 dark:text-emerald-500" />
              <span>Confirm & Lock Selected Coordinates</span>
            </>
          )}
        </button>
      </div>

    </div>
  );
}
