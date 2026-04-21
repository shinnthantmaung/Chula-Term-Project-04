// ==========================================
// MULTI-SITE WEATHER MONITORING MODULE
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    // 1. STATE & STORAGE
    const STORAGE_KEY = 'probuild_weatherSites';
    let weatherSites = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    let selectedLat = null;
    let selectedLng = null;
    let map = null;
    let mapMarker = null;

    // 2. DOM ELEMENTS
    const mapContainer = document.getElementById('weather-map-picker');
    const coordsDebug = document.getElementById('weather-coords-debug');
    const siteNameInput = document.getElementById('weather-site-name');
    const btnAddSite = document.getElementById('btn-add-weather-site');
    const btnRefresh = document.getElementById('btn-refresh-weather');
    const sitesList = document.getElementById('weather-sites-list');

    // WMO Weather Code Mapper -> Lucide Icons
    function getWeatherDescAndIcon(code) {
        if (code === 0) return { icon: 'sun', desc: 'Clear sky' };
        if (code === 1 || code === 2) return { icon: 'cloud-sun', desc: 'Partly cloudy' };
        if (code === 3) return { icon: 'cloud', desc: 'Overcast' };
        if (code >= 45 && code <= 48) return { icon: 'cloud-fog', desc: 'Fog' };
        if (code >= 51 && code <= 55) return { icon: 'cloud-drizzle', desc: 'Drizzle' };
        if (code >= 61 && code <= 65) return { icon: 'cloud-rain', desc: 'Rain' };
        if (code >= 66 && code <= 67) return { icon: 'cloud-rain', desc: 'Freezing Rain' };
        if (code >= 71 && code <= 77) return { icon: 'snowflake', desc: 'Snow' };
        if (code >= 80 && code <= 82) return { icon: 'cloud-rain', desc: 'Rain showers' };
        if (code >= 95 && code <= 99) return { icon: 'cloud-lightning', desc: 'Thunderstorm' };
        return { icon: 'cloud', desc: 'Unknown' };
    }

    // 3. MAP INITIALIZATION 
    // We defer map rendering slightly to ensure the tab has fully unhidden to avoid Leaflet tile dimension bugs
    const weatherTabBtn = document.querySelector('[data-target="weather-tab"]');
    if (weatherTabBtn) {
        weatherTabBtn.addEventListener('click', () => {
            setTimeout(() => {
                if (!map && mapContainer) {
                    // Default view: Bangkok
                    map = L.map('weather-map-picker').setView([13.7563, 100.5018], 10);
                    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
                        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
                        subdomains: 'abcd',
                        maxZoom: 20
                    }).addTo(map);

                    map.on('click', (e) => {
                        selectedLat = e.latlng.lat;
                        selectedLng = e.latlng.lng;

                        if (mapMarker) {
                            mapMarker.setLatLng(e.latlng);
                        } else {
                            mapMarker = L.marker(e.latlng).addTo(map);
                        }

                        coordsDebug.textContent = `Lat: ${selectedLat.toFixed(4)}, Lng: ${selectedLng.toFixed(4)}`;
                    });
                } else if (map) {
                    map.invalidateSize(); // Fixes tile loading issues on tab switch
                }
            }, 400); // Wait 400ms for parent slide-out animation to complete and display: flex to set
        });
    }

    // 4. FIND CURRENT LOCATION (GEOLOCATION API)
    const btnFindMe = document.getElementById('btn-find-me');
    btnFindMe?.addEventListener('click', () => {
        if (!navigator.geolocation) {
            window.showToast('Geolocation is not supported by your browser.', true);
            return;
        }

        btnFindMe.innerHTML = '<div class="spinner" style="width: 14px; height: 14px; border-width: 2px; margin-right: 5px; display: inline-block;"></div> Locate';

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                selectedLat = pos.coords.latitude;
                selectedLng = pos.coords.longitude;

                if (!map) {
                    window.showToast('Map is not initialized yet.', true);
                    return;
                }

                if (mapMarker) {
                    mapMarker.setLatLng([selectedLat, selectedLng]);
                } else {
                    mapMarker = L.marker([selectedLat, selectedLng]).addTo(map);
                }

                map.setView([selectedLat, selectedLng], 14);
                coordsDebug.textContent = `Lat: ${selectedLat.toFixed(4)}, Lng: ${selectedLng.toFixed(4)}`;

                btnFindMe.innerHTML = '<i data-lucide="crosshair"></i> Find Me';
                lucide.createIcons();
            },
            (err) => {
                window.showToast('Unable to retrieve location.', true);
                btnFindMe.innerHTML = '<i data-lucide="crosshair"></i> Find Me';
                lucide.createIcons();
            }
        );
    });

    // 4. ADD SITE FUNCTION
    btnAddSite?.addEventListener('click', () => {
        const name = siteNameInput.value.trim();
        if (!name) {
            window.showToast('Please enter a Site Name.', true);
            return;
        }
        if (selectedLat == null || selectedLng == null || isNaN(selectedLat) || isNaN(selectedLng)) {
            window.showToast('Please click on the map to validly mark the location.', true);
            return;
        }

        const newSite = {
            id: Date.now().toString(),
            name: name,
            lat: selectedLat,
            lng: selectedLng
        };

        weatherSites.push(newSite);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(weatherSites));
        
        siteNameInput.value = '';
        if (mapMarker) {
            map.removeLayer(mapMarker);
            mapMarker = null;
        }
        selectedLat = null;
        selectedLng = null;
        coordsDebug.textContent = 'Lat: 0.00, Lng: 0.00';
        
        window.showToast(`Site "${name}" added successfully.`);
        renderSites();
    });

    // 5. RENDER SITES DASHBOARD
    function renderSites() {
        if (!sitesList) return;
        
        if (weatherSites.length === 0) {
            sitesList.innerHTML = `
                <div class="empty-state">
                    <i data-lucide="map"></i> No active construction sites. Pinpoint a site to launch monitoring.
                </div>
            `;
            lucide.createIcons();
            return;
        }

        sitesList.innerHTML = ''; // Clear to rebuild

        weatherSites.forEach((site) => {
            try {
                // Fallback variables to securely prevent "Blank Screen of Death" crashing
                const safeLat = parseFloat(site.lat) || 0;
                const safeLng = parseFloat(site.lng) || 0;
                const safeName = site.name || 'Unnamed Area';

                // Create Card Container
                const card = document.createElement('div');
                card.className = 'comp-row';
                card.style.flexDirection = 'column';
                card.style.alignItems = 'stretch';
                
                // Initial Loading HTML
                card.innerHTML = `
                    <div class="d-flex justify-between align-center border-bottom pb-1" style="border-bottom: 1px solid var(--glass-border); padding-bottom: 0.5rem; margin-bottom: 0.5rem;">
                        <div>
                            <h4 style="margin: 0; color: var(--primary); font-size: 1.1rem; text-shadow: 0 1px 2px rgba(0,0,0,0.1);">${safeName}</h4>
                            <span style="font-size: 0.85rem; font-family: monospace; color: var(--text-primary); opacity: 0.7;">Lat: ${safeLat.toFixed(4)}, Lng: ${safeLng.toFixed(4)}</span>
                        </div>
                        <button class="btn-remove" onclick="window.removeWeatherSite('${site.id}')" title="Remove Site" style="background: transparent; border: none; cursor: pointer; color: var(--primary);">
                            <i data-lucide="trash-2"></i>
                        </button>
                    </div>
                    
                    <div id="weather-data-${site.id}" class="d-flex flex-col align-center" style="padding: 1rem 0; color: var(--text-primary);">
                        <div class="spinner" style="border-top-color: var(--primary);"></div>
                        <span style="font-size: 0.85rem; margin-top: 1rem; color: var(--text-primary);">Fetching multi-node weather telemetry...</span>
                    </div>
                `;
                
                sitesList.appendChild(card);
                
                // Execute API Fetch uniquely for this node
                fetchWeatherData(site);

            } catch (error) {
                console.error("Skipped rendering corrupted site memory:", error);
            }
        });

        lucide.createIcons();
    }

    // Make remove globally accessible to the onclick handler
    window.removeWeatherSite = (id) => {
        weatherSites = weatherSites.filter(s => s.id !== id);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(weatherSites));
        renderSites();
    };

    // 6. FETCH API & POPULATE CARD
    async function fetchWeatherData(site) {
        const container = document.getElementById(`weather-data-${site.id}`);
        if (!container) return;

        try {
            // Open-Meteo API URL (No Key required)
            const url = `https://api.open-meteo.com/v1/forecast?latitude=${site.lat}&longitude=${site.lng}&current=temperature_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto`;

            const response = await fetch(url);
            if (!response.ok) throw new Error('API Rate Limit or Network Error');

            const data = await response.json();

            // Destructure payload
            const currentTemp = data.current.temperature_2m;
            const windSpeed = data.current.wind_speed_10m;
            const wc = data.current.weather_code;
            const rainProb = data.daily.precipitation_probability_max[0]; // Today's max precipitation chance

            const wDesc = getWeatherDescAndIcon(wc);

            // Construct Alert Banners
            let alertHtml = '';
            if (rainProb > 60) {
                alertHtml += `
                    <div class="status-error mt-1" style="padding: 0.5rem; text-align: center; font-weight: bold; border-radius: 8px;">
                        ⚠️ HIGH RAIN RISK (${rainProb}%): Delay concreting operations
                    </div>
                `;
            }
            if (windSpeed > 40) {
                alertHtml += `
                    <div class="status-error mt-1" style="padding: 0.5rem; text-align: center; font-weight: bold; border-radius: 8px;">
                        ⚠️ HIGH WIND (${windSpeed} km/h): Unsafe for crane operations
                    </div>
                `;
            }

            // Construct 7-Day Forecast HTML
            let forecastHtml = '<div class="forecast-scroller d-flex mt-1" style="gap: 10px; flex-wrap: wrap; padding-bottom: 0.5rem;">';

            for (let i = 0; i < 7; i++) {
                const dateStr = data.daily.time[i]; // 'YYYY-MM-DD'
                const dateObj = new Date(dateStr);
                const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
                const maxT = Math.round(data.daily.temperature_2m_max[i]);
                const minT = Math.round(data.daily.temperature_2m_min[i]);
                const dIcon = getWeatherDescAndIcon(data.daily.weather_code[i]).icon;

                forecastHtml += `
                    <div class="d-flex flex-col align-center" style="flex: 1; min-width: 60px; padding: 0.5rem; background: rgba(232, 0, 111, 0.08); border: 1px solid rgba(232, 0, 111, 0.2); border-radius: 12px; color: var(--text-primary);">
                        <span style="font-size: 0.8rem; font-weight: bold;">${i === 0 ? 'Today' : dayName}</span>
                        <i data-lucide="${dIcon}" style="margin: 0.5rem 0; width: 22px; height: 22px; color: var(--primary);"></i>
                        <span style="font-size: 0.9rem;">${maxT}° <span style="font-size: 0.75rem; opacity: 0.6;">${minT}°</span></span>
                    </div>
                `;
            }
            forecastHtml += '</div>';

            // Custom Scrollbar styles will be handled globally, but inline is fine for structural gap

            // Inject Loaded Data
            container.innerHTML = `
                <div class="d-flex w-100 justify-between align-center" style="gap: 1rem; flex-wrap: wrap; color: var(--text-primary);">
                    
                    <!-- Primary Stat Block -->
                    <div class="d-flex align-center" style="gap: 1rem;">
                        <div class="stat-icon" style="width: 64px; height: 64px; background: rgba(232, 0, 111, 0.1); border-radius: 12px; display: flex; align-items: center; justify-content: center;">
                            <i data-lucide="${wDesc.icon}" style="width: 32px; height: 32px; color: var(--primary);"></i>
                        </div>
                        <div>
                            <h2 style="font-size: 2.2rem; margin: 0; line-height: 1; color: var(--text-primary);">${currentTemp}<span style="font-size: 1.2rem; opacity: 0.6;">°C</span></h2>
                            <span style="font-weight: 500; color: var(--text-primary); opacity: 0.9;">${wDesc.desc}</span>
                        </div>
                    </div>

                    <!-- Secondary Telemetry -->
                    <div class="d-flex" style="gap: 1.5rem; color: var(--text-primary);">
                        <div class="d-flex flex-col align-center">
                            <i data-lucide="cloud-rain" style="color: var(--primary); margin-bottom: 0.25rem;"></i>
                            <span style="font-size: 0.8rem; opacity: 0.7;">Rain Prob.</span>
                            <strong style="${rainProb > 60 ? 'color: var(--danger);' : ''}">${rainProb}%</strong>
                        </div>
                        <div class="d-flex flex-col align-center">
                            <i data-lucide="wind" style="color: var(--primary); margin-bottom: 0.25rem;"></i>
                            <span style="font-size: 0.8rem; opacity: 0.7;">Wind</span>
                            <strong style="${windSpeed > 40 ? 'color: var(--danger);' : ''}">${windSpeed} km/h</strong>
                        </div>
                    </div>
                </div>

                ${alertHtml}
                
                <h5 class="mt-1" style="color: var(--text-primary); font-size: 14px; margin-bottom: 0.5rem; font-weight: 600;">7-Day Forecast</h5>
                ${forecastHtml}
            `;

            // Re-bind dynamically injected icons
            lucide.createIcons();

        } catch (error) {
            console.error(error);
            container.innerHTML = `
                <div class="status-error" style="text-align: center; padding: 1rem;">
                    <i data-lucide="alert-triangle"></i>
                    <p>Failed to connect to weather satellites. Please check your network.</p>
                </div>
            `;
            lucide.createIcons();
        }
    }

    // Refresh Button Binding
    btnRefresh?.addEventListener('click', () => {
        window.showToast('Syncing weather telemetry...', false);
        renderSites();
    });

    // Auto-refresh hook every 10 minutes (600,000 ms)
    setInterval(() => {
        if (weatherSites.length > 0) {
            renderSites();
        }
    }, 600000);

    // Initial load
    renderSites();
});
