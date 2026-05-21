/* ==========================================================================
   METEORML CLIENT CONTROLLER (VANILLA JS + CHART.JS + WEATHER EFFECT CANVAS)
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    // ----------------------------------------------------
    // 1. STATE VARIABLES & REFERENCES
    // ----------------------------------------------------
    let currentTheme = localStorage.getItem('theme') || 'dark';
    let activeWeatherEffect = 'sunny'; // sunny, cloudy, rainy, stormy
    let historyLogs = [];
    let trendsChart = null;
    let activeChartTab = 'temp'; // temp or rain

    // DOM Elements
    const body = document.body;
    const headerTime = document.getElementById('header-time');
    const themeToggleBtn = document.getElementById('theme-toggle');
    const weatherCanvas = document.getElementById('weather-canvas');
    const weatherForm = document.getElementById('weather-form');
    
    // Sliders
    const sliders = {
        temperature: document.getElementById('temperature'),
        humidity: document.getElementById('humidity'),
        pressure: document.getElementById('pressure'),
        wind_speed: document.getElementById('wind_speed'),
        cloud_cover: document.getElementById('cloud_cover'),
        visibility: document.getElementById('visibility'),
        dew_point: document.getElementById('dew_point'),
        uv_index: document.getElementById('uv_index'),
        precipitation: document.getElementById('precipitation')
    };

    // Location search
    const locationInput = document.getElementById('location-input');
    const searchBtn = document.getElementById('search-btn');
    const gpsBtn = document.getElementById('gps-btn');
    const searchStatus = document.getElementById('search-status');

    // Terminal Card States
    const stateStandby = document.getElementById('state-standby');
    const stateLoading = document.getElementById('state-loading');
    const stateSuccess = document.getElementById('state-success');
    const dismissBtn = document.getElementById('dismiss-btn');
    const resetBtn = document.getElementById('reset-btn');

    // Telemetry and Success Card Nodes
    const predConditionTitle = document.getElementById('pred-condition-title');
    const predRainPercent = document.getElementById('pred-rain-percent');
    const predTomorrowTemp = document.getElementById('pred-tomorrow-temp');
    const predTomorrowHumidity = document.getElementById('pred-tomorrow-humidity');
    const predForecastSummary = document.getElementById('pred-forecast-summary');
    const rainConfidenceText = document.getElementById('rain-confidence-text');
    const weatherIconGiant = document.getElementById('weather-icon-giant');
    const resultTimestamp = document.getElementById('result-timestamp');
    const resultLocationBadge = document.getElementById('result-location-badge');
    const rainGaugeCircle = document.getElementById('rain-gauge');
    const tempTrendArrow = document.getElementById('temp-trend-arrow');
    const humidTrendArrow = document.getElementById('humid-trend-arrow');

    // Chart Tabs
    const tabTempBtn = document.getElementById('tab-temp-btn');
    const tabRainBtn = document.getElementById('tab-rain-btn');

    // ----------------------------------------------------
    // 2. THEME AND CLOCK
    // ----------------------------------------------------
    function initTheme() {
        if (currentTheme === 'light') {
            body.classList.remove('dark-theme');
            body.classList.add('light-theme');
        } else {
            body.classList.add('dark-theme');
            body.classList.remove('light-theme');
        }
    }

    themeToggleBtn.addEventListener('click', () => {
        if (body.classList.contains('dark-theme')) {
            body.classList.remove('dark-theme');
            body.classList.add('light-theme');
            currentTheme = 'light';
        } else {
            body.classList.add('dark-theme');
            body.classList.remove('light-theme');
            currentTheme = 'dark';
        }
        localStorage.setItem('theme', currentTheme);
        if (trendsChart) updateChartTheme();
    });

    function startLiveClock() {
        const updateClock = () => {
            const now = new Date();
            headerTime.querySelector('span').textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        };
        updateClock();
        setInterval(updateClock, 1000);
    }

    // ----------------------------------------------------
    // 3. BACKGROUND WEATHER EFFECT CANVAS
    // ----------------------------------------------------
    const ctx = weatherCanvas.getContext('2d');
    let animationFrameId;
    let particles = [];
    let canvasWidth = 0;
    let canvasHeight = 0;
    let thunderAlpha = 0; // lightning flashes

    function resizeCanvas() {
        canvasWidth = window.innerWidth;
        canvasHeight = window.innerHeight;
        weatherCanvas.width = canvasWidth;
        weatherCanvas.height = canvasHeight;
        initParticles();
    }

    window.addEventListener('resize', resizeCanvas);

    class WeatherParticle {
        constructor(type) {
            this.type = type;
            this.reset();
        }

        reset() {
            this.x = Math.random() * canvasWidth;
            if (this.type === 'rain' || this.type === 'storm') {
                this.y = Math.random() * -100 - 20;
                this.speedY = Math.random() * 12 + 10;
                this.speedX = Math.random() * -3 - 1; // fall diagonally
                this.length = Math.random() * 20 + 15;
                this.width = Math.random() * 1.5 + 0.8;
                this.color = currentTheme === 'dark' ? 'rgba(56, 189, 248, 0.4)' : 'rgba(2, 132, 199, 0.45)';
            } else if (this.type === 'sunbeam') {
                this.y = Math.random() * canvasHeight;
                this.speedY = (Math.random() * -0.5 - 0.2); // slowly float up
                this.speedX = (Math.random() * 0.4 - 0.2);
                this.radius = Math.random() * 25 + 5;
                this.opacity = Math.random() * 0.12 + 0.02;
                this.color = currentTheme === 'dark' ? `rgba(251, 146, 60, ${this.opacity})` : `rgba(234, 88, 12, ${this.opacity})`;
            } else if (this.type === 'cloud') {
                // Large drifting shapes
                this.x = Math.random() * (canvasWidth + 400) - 200;
                this.y = Math.random() * (canvasHeight * 0.35);
                this.speedX = Math.random() * 0.2 + 0.05;
                this.radius = Math.random() * 100 + 80;
                this.opacity = currentTheme === 'dark' ? 0.08 : 0.12;
            }
        }

        update() {
            this.x += this.speedX;
            this.y += this.speedY;

            if (this.type === 'rain' || this.type === 'storm') {
                if (this.y > canvasHeight || this.x < -20) {
                    this.reset();
                }
            } else if (this.type === 'sunbeam') {
                if (this.y < -50 || this.x < -50 || this.x > canvasWidth + 50) {
                    this.reset();
                }
            } else if (this.type === 'cloud') {
                if (this.x > canvasWidth + 300) {
                    this.x = -300;
                    this.y = Math.random() * (canvasHeight * 0.35);
                }
            }
        }

        draw() {
            ctx.beginPath();
            if (this.type === 'rain' || this.type === 'storm') {
                ctx.strokeStyle = this.color;
                ctx.lineWidth = this.width;
                ctx.moveTo(this.x, this.y);
                ctx.lineTo(this.x + this.speedX * 1.5, this.y + this.length);
                ctx.stroke();
            } else if (this.type === 'sunbeam') {
                ctx.fillStyle = this.color;
                ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
                ctx.fill();
            } else if (this.type === 'cloud') {
                ctx.fillStyle = currentTheme === 'dark' ? `rgba(255, 255, 255, ${this.opacity})` : `rgba(255, 255, 255, ${this.opacity})`;
                ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
                ctx.arc(this.x + 60, this.y + 20, this.radius * 0.8, 0, Math.PI * 2);
                ctx.arc(this.x - 60, this.y + 10, this.radius * 0.85, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    function initParticles() {
        particles = [];
        let count = 0;
        
        if (activeWeatherEffect === 'sunny') {
            count = 45;
            for (let i = 0; i < count; i++) {
                particles.push(new WeatherParticle('sunbeam'));
            }
        } else if (activeWeatherEffect === 'cloudy') {
            count = 6;
            for (let i = 0; i < count; i++) {
                particles.push(new WeatherParticle('cloud'));
            }
        } else if (activeWeatherEffect === 'rainy') {
            count = 120;
            for (let i = 0; i < count; i++) {
                particles.push(new WeatherParticle('rain'));
            }
            // Add a few clouds too
            for (let i = 0; i < 3; i++) {
                particles.push(new WeatherParticle('cloud'));
            }
        } else if (activeWeatherEffect === 'stormy') {
            count = 200;
            for (let i = 0; i < count; i++) {
                particles.push(new WeatherParticle('storm'));
            }
            for (let i = 0; i < 4; i++) {
                particles.push(new WeatherParticle('cloud'));
            }
        }
    }

    function changeWeatherEffect(condition) {
        const lower = condition.toLowerCase();
        let targetEffect = 'sunny';
        if (lower.includes('cloud')) targetEffect = 'cloudy';
        else if (lower.includes('rain')) targetEffect = 'rainy';
        else if (lower.includes('storm')) targetEffect = 'stormy';
        
        if (targetEffect !== activeWeatherEffect) {
            activeWeatherEffect = targetEffect;
            initParticles();
        }
    }

    function drawWeatherCanvas() {
        ctx.clearRect(0, 0, canvasWidth, canvasHeight);

        // 1. Draw static solar gradient glows for sunny day
        if (activeWeatherEffect === 'sunny') {
            const solarGlow = ctx.createRadialGradient(
                canvasWidth, 0, 100, 
                canvasWidth, 0, canvasWidth * 0.7
            );
            if (currentTheme === 'dark') {
                solarGlow.addColorStop(0, 'rgba(251, 146, 60, 0.08)');
                solarGlow.addColorStop(1, 'rgba(9, 13, 22, 0)');
            } else {
                solarGlow.addColorStop(0, 'rgba(251, 146, 60, 0.12)');
                solarGlow.addColorStop(1, 'rgba(240, 249, 255, 0)');
            }
            ctx.fillStyle = solarGlow;
            ctx.fillRect(0, 0, canvasWidth, canvasHeight);
        }

        // 2. Draw Storm Lightning Flashes
        if (activeWeatherEffect === 'stormy') {
            // Occasional lightning triggering
            if (Math.random() > 0.993 && thunderAlpha === 0) {
                thunderAlpha = Math.random() * 0.4 + 0.3; // white strike
            }
            if (thunderAlpha > 0) {
                ctx.fillStyle = `rgba(255, 255, 255, ${thunderAlpha})`;
                ctx.fillRect(0, 0, canvasWidth, canvasHeight);
                thunderAlpha -= 0.04;
                if (thunderAlpha < 0) thunderAlpha = 0;
            }
        }

        // 3. Update & Draw Particles
        for (let i = 0; i < particles.length; i++) {
            particles[i].update();
            particles[i].draw();
        }

        animationFrameId = requestAnimationFrame(drawWeatherCanvas);
    }

    // Initialize Canvas
    resizeCanvas();
    drawWeatherCanvas();

    // ----------------------------------------------------
    // 4. SLIDERS CONTROLS & THERMODYNAMIC SYNC
    // ----------------------------------------------------
    function syncSliderBadges() {
        Object.keys(sliders).forEach(key => {
            const slider = sliders[key];
            const badge = document.getElementById(`${key}-badge`);
            if (slider && badge) {
                let suffix = '';
                if (key === 'temperature' || key === 'dew_point') suffix = ' °C';
                else if (key === 'humidity' || key === 'cloud_cover') suffix = ' %';
                else if (key === 'pressure') suffix = ' hPa';
                else if (key === 'wind_speed') suffix = ' km/h';
                else if (key === 'visibility') suffix = ' km';
                else if (key === 'precipitation') suffix = ' mm/h';
                else if (key === 'uv_index') suffix = '';

                badge.textContent = `${parseFloat(slider.value).toFixed(key === 'precipitation' || key === 'wind_speed' || key === 'visibility' ? 1 : 0)}${suffix}`;
            }
        });
    }

    // Attach input event listeners
    Object.keys(sliders).forEach(key => {
        const slider = sliders[key];
        slider.addEventListener('input', () => {
            syncSliderBadges();
            
            // Physical limit: Dew Point cannot exceed Temperature
            if (key === 'temperature' || key === 'dew_point') {
                const tempVal = parseFloat(sliders.temperature.value);
                const dewVal = parseFloat(sliders.dew_point.value);
                const dewWarning = document.getElementById('dew-point-warning');
                
                // Dynamically lock slider maximum
                sliders.dew_point.max = tempVal;
                
                if (dewVal > tempVal) {
                    sliders.dew_point.value = tempVal;
                    dewWarning.style.display = 'block';
                    setTimeout(() => { dewWarning.style.display = 'none'; }, 2500);
                }
                syncSliderBadges();
            }
        });
    });

    syncSliderBadges();

    // ----------------------------------------------------
    // 5. OPEN-METEO API & GPS GEOLOCATION SEARCH
    // ----------------------------------------------------
    
    function showSearchStatus(text, type) {
        searchStatus.className = `search-status ${type}`;
        searchStatus.innerHTML = text;
        if (type === 'success' || type === 'error') {
            setTimeout(() => { searchStatus.style.display = 'none'; }, 8000);
        }
    }

    async function fetchWeatherByCoordinates(lat, lon, label) {
        showSearchStatus(`<i class="fa-solid fa-spinner animate-spin"></i> Fetching meteorological parameters...`, 'info');
        
        try {
            // 1. Fetch current weather from Open-Meteo (no API keys required)
            const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,pressure_msl,wind_speed_10m,cloud_cover,visibility,uv_index,precipitation`;
            const response = await fetch(weatherUrl);
            
            if (!response.ok) throw new Error("Weather database offline.");
            const data = await response.json();
            
            const curr = data.current;
            if (!curr) throw new Error("Meteorological records corrupted.");

            // 2. Map coordinates results to sliders
            // Map values with animation scaling
            animateSliderTo('temperature', curr.temperature_2m);
            animateSliderTo('humidity', curr.relative_humidity_2m);
            animateSliderTo('pressure', curr.pressure_msl);
            animateSliderTo('wind_speed', curr.wind_speed_10m);
            animateSliderTo('cloud_cover', curr.cloud_cover);
            
            // Visibility comes in meters, convert to km (cap at 20 max)
            const visibilityKm = Math.min(curr.visibility / 1000.0, 30.0);
            animateSliderTo('visibility', visibilityKm);
            
            animateSliderTo('uv_index', Math.round(curr.uv_index));
            animateSliderTo('precipitation', curr.precipitation);

            // Compute Dew Point physically from Temp & Humidity
            // Td = T - ((100 - RH)/5)
            const dewPoint = curr.temperature_2m - ((100.0 - curr.relative_humidity_2m) / 5.0);
            animateSliderTo('dew_point', Math.min(dewPoint, curr.temperature_2m));

            showSearchStatus(`<i class="fa-solid fa-square-check"></i> Sliders auto-filled: <strong>${label}</strong>`, 'success');
            
            // Populate Location input to pass down to our REST API
            locationInput.value = label;
        } catch (e) {
            showSearchStatus(`<i class="fa-solid fa-circle-exorder"></i> Weather lookup failed: ${e.message}`, 'error');
        }
    }

    function animateSliderTo(key, targetVal) {
        const slider = sliders[key];
        if (!slider) return;
        
        // Convert to numerical values
        const startVal = parseFloat(slider.value);
        const targetNum = parseFloat(targetVal);
        
        // Check bounds and scale slider dynamically if target is out of default bounds
        if (targetNum < parseFloat(slider.min)) slider.min = Math.floor(targetNum - 5);
        if (targetNum > parseFloat(slider.max)) slider.max = Math.ceil(targetNum + 5);

        let currentVal = startVal;
        const steps = 18;
        const diff = (targetNum - startVal) / steps;
        let stepCount = 0;

        const interval = setInterval(() => {
            currentVal += diff;
            slider.value = currentVal;
            syncSliderBadges();
            stepCount++;
            
            if (stepCount >= steps) {
                slider.value = targetNum;
                syncSliderBadges();
                clearInterval(interval);
            }
        }, 15);
    }

    // Geocoding search logic
    async function handleSearch() {
        const query = locationInput.value.trim();
        if (!query) {
            showSearchStatus(`<i class="fa-solid fa-circle-info"></i> Please enter a city name first.`, 'info');
            return;
        }

        showSearchStatus(`<i class="fa-solid fa-spinner animate-spin"></i> Geocoding search coordinates...`, 'info');

        try {
            const geocodeUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en&format=json`;
            const response = await fetch(geocodeUrl);
            
            if (!response.ok) throw new Error("Geocoding service unavailable.");
            const data = await response.json();
            
            if (!data.results || data.results.length === 0) {
                throw new Error(`Location "${query}" not found in database.`);
            }

            const res = data.results[0];
            const countryLabel = res.country_code ? `, ${res.country_code.toUpperCase()}` : '';
            const fullLabel = `${res.name}${countryLabel}`;
            
            await fetchWeatherByCoordinates(res.latitude, res.longitude, fullLabel);
        } catch (e) {
            showSearchStatus(`<i class="fa-solid fa-triangle-exclamation"></i> Lookup error: ${e.message}`, 'error');
        }
    }

    searchBtn.addEventListener('click', handleSearch);
    locationInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleSearch();
        }
    });

    // Geolocation GPS lookup
    gpsBtn.addEventListener('click', () => {
        if (!navigator.geolocation) {
            showSearchStatus(`<i class="fa-solid fa-circle-exorder"></i> Geolocation is not supported by your browser.`, 'error');
            return;
        }

        showSearchStatus(`<i class="fa-solid fa-spinner animate-spin"></i> Querying satellite GPS...`, 'info');

        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const lat = position.coords.latitude;
                const lon = position.coords.longitude;
                const gpsLabel = `GPS: ${lat.toFixed(3)}N, ${lon.toFixed(3)}E`;
                await fetchWeatherByCoordinates(lat, lon, gpsLabel);
            },
            (error) => {
                showSearchStatus(`<i class="fa-solid fa-triangle-exclamation"></i> GPS Access Denied: ${error.message}`, 'error');
            },
            { enableHighAccuracy: true, timeout: 5000 }
        );
    });

    // ----------------------------------------------------
    // 6. REST API PREDICTION & CUSTOM LOADING ANIMATIONS
    // ----------------------------------------------------
    
    function switchTerminalState(state) {
        stateStandby.classList.remove('active');
        stateLoading.classList.remove('active');
        stateSuccess.classList.remove('active');

        if (state === 'standby') stateStandby.classList.add('active');
        else if (state === 'loading') stateLoading.classList.add('active');
        else if (state === 'success') stateSuccess.classList.add('active');
    }

    weatherForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const tempVal = parseFloat(sliders.temperature.value);
        const dewVal = parseFloat(sliders.dew_point.value);
        
        if (dewVal > tempVal) {
            showSearchStatus(`<i class="fa-solid fa-circle-exorder"></i> Dew point cannot exceed Temperature!`, 'error');
            return;
        }

        // Switch to Loading console
        switchTerminalState('loading');
        
        // Stagger terminal lines animation
        const consoleLines = document.querySelectorAll('.loading-console .console-line');
        consoleLines.forEach((line) => {
            line.style.animation = 'none';
            // Force redraw
            void line.offsetWidth; 
            line.style.animation = null;
        });

        // Pack JSON payload
        const payload = {
            temperature: tempVal,
            humidity: parseFloat(sliders.humidity.value),
            pressure: parseFloat(sliders.pressure.value),
            wind_speed: parseFloat(sliders.wind_speed.value),
            cloud_cover: parseFloat(sliders.cloud_cover.value),
            visibility: parseFloat(sliders.visibility.value),
            dew_point: dewVal,
            uv_index: parseFloat(sliders.uv_index.value),
            precipitation: parseFloat(sliders.precipitation.value),
            location: locationInput.value.trim()
        };

        // Delay prediction fetch slightly to let terminal animations breathe
        setTimeout(async () => {
            try {
                const response = await fetch('/api/predict', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                
                const data = await response.json();
                
                if (!response.ok) {
                    throw new Error(data.message || "REST API error.");
                }

                // Render success screen with predictions
                populatePredictionResults(data, payload.temperature, payload.humidity);
            } catch (err) {
                switchTerminalState('standby');
                showSearchStatus(`<i class="fa-solid fa-circle-exorder"></i> REST API prediction failed: ${err.message}`, 'error');
            }
        }, 1500); // 1.5 seconds is the sweet spot
    });

    function populatePredictionResults(res, todayTemp, todayHumidity) {
        switchTerminalState('success');
        
        const p = res.predictions;
        
        // 1. Weather Icon and Title mapping
        predConditionTitle.textContent = `${p.weather_condition}`;
        resultTimestamp.textContent = `Simulation ID: #${res.prediction_id}`;
        resultLocationBadge.innerHTML = `<i class="fa-solid fa-location-dot"></i> ${res.location || 'Manual Input'}`;

        let iconHtml = '';
        const condLower = p.weather_condition.toLowerCase();
        
        if (condLower === 'sunny') {
            iconHtml = `<i class="fa-solid fa-sun text-orange animate-spin-slow"></i>`;
            predConditionTitle.className = 'text-orange';
        } else if (condLower === 'cloudy') {
            iconHtml = `<i class="fa-solid fa-cloud text-secondary animate-pulse"></i>`;
            predConditionTitle.className = 'text-secondary';
        } else if (condLower === 'rainy') {
            iconHtml = `<i class="fa-solid fa-cloud-showers-heavy text-blue"></i>`;
            predConditionTitle.className = 'text-blue';
        } else if (condLower === 'stormy') {
            iconHtml = `<i class="fa-solid fa-cloud-bolt text-purple animate-pulse"></i>`;
            predConditionTitle.className = 'text-purple';
        }
        weatherIconGiant.innerHTML = iconHtml;

        // 2. Circular Rain progress gauge
        predRainPercent.textContent = `${p.rain_probability}%`;
        // Circle circumference is 251.2
        const dashOffset = 251.2 * (1.0 - p.rain_probability / 100.0);
        rainGaugeCircle.style.strokeDashoffset = dashOffset;

        // Color coding the confidence gauge
        if (p.rain_probability < 30) {
            rainGaugeCircle.style.stroke = 'var(--accent-orange)';
            rainConfidenceText.textContent = `Dry atmospheric profile. Model predicts high likelihood of clear, sunny skies.`;
        } else if (p.rain_probability < 65) {
            rainGaugeCircle.style.stroke = 'var(--accent-purple)';
            rainConfidenceText.textContent = `Transitional climate boundary. Light precipitation or cloud formations are probable.`;
        } else {
            rainGaugeCircle.style.stroke = 'var(--accent-blue)';
            rainConfidenceText.textContent = `High density vapor levels. Condensation values signify imminent precipitation cycles.`;
        }

        // 3. Tomorrow's Forecast values
        predTomorrowTemp.textContent = `${p.tomorrow_temperature.toFixed(1)} °C`;
        predTomorrowHumidity.textContent = `${p.tomorrow_humidity.toFixed(0)} %`;

        // Tomorrow's trend indicators
        const tempDiff = p.tomorrow_temperature - todayTemp;
        if (tempDiff > 1.0) {
            tempTrendArrow.innerHTML = `<i class="fa-solid fa-circle-chevron-up text-red" title="Temperature rising tomorrow by ${tempDiff.toFixed(1)}°C"></i>`;
        } else if (tempDiff < -1.0) {
            tempTrendArrow.innerHTML = `<i class="fa-solid fa-circle-chevron-down text-blue" title="Temperature dropping tomorrow by ${Math.abs(tempDiff).toFixed(1)}°C"></i>`;
        } else {
            tempTrendArrow.innerHTML = `<i class="fa-solid fa-minus text-tertiary" title="Stable temperature tomorrow"></i>`;
        }

        const humidDiff = p.tomorrow_humidity - todayHumidity;
        if (humidDiff > 4.0) {
            humidTrendArrow.innerHTML = `<i class="fa-solid fa-circle-chevron-up text-blue" title="Humidity increasing tomorrow by ${humidDiff.toFixed(0)}%"></i>`;
        } else if (humidDiff < -4.0) {
            humidTrendArrow.innerHTML = `<i class="fa-solid fa-circle-chevron-down text-orange" title="Humidity dropping tomorrow by ${Math.abs(humidDiff).toFixed(0)}%"></i>`;
        } else {
            humidTrendArrow.innerHTML = `<i class="fa-solid fa-minus text-tertiary" title="Stable humidity tomorrow"></i>`;
        }

        // Dynamic summary
        let summaryText = `Tomorrow's forecast predicts a temperature of ${p.tomorrow_temperature.toFixed(1)}°C and relative humidity of ${p.tomorrow_humidity.toFixed(0)}%. `;
        if (condLower === 'stormy') {
            summaryText += `Severe meteorological conditions simulated. Active thunderheads, strong wind vectors, and flash precipitation are highly probable.`;
        } else if (condLower === 'rainy') {
            summaryText += `Atmospheric layers remain saturated. Continuous rainfall can be expected under thick overcast decks.`;
        } else if (condLower === 'cloudy') {
            summaryText += `Moisture clouds are settling, but thermal updrafts should hold off rain. Expect dim daylight conditions.`;
        } else {
            summaryText += `High-pressure solar shields are active. Minimal cloud decks mean clean atmosphere and high direct UV exposure.`;
        }
        predForecastSummary.textContent = summaryText;

        // 4. Update the Canvas Background weather effect!
        changeWeatherEffect(p.weather_condition);

        // 5. Update History table and Trend Charts
        refreshHistory();
    }

    dismissBtn.addEventListener('click', () => {
        switchTerminalState('standby');
    });

    resetBtn.addEventListener('click', () => {
        weatherForm.reset();
        locationInput.value = '';
        syncSliderBadges();
        switchTerminalState('standby');
        changeWeatherEffect('sunny');
    });

    // ----------------------------------------------------
    // 7. SQL DATABASE HISTORY TABLE & TELEMETRY LOOKUPS
    // ----------------------------------------------------
    
    async function loadTelemetryMetrics() {
        try {
            const res = await fetch('/api/metrics');
            const data = await res.json();
            
            if (data.status === 'success') {
                const m = data.metrics;
                document.getElementById('health-weather-acc').textContent = `${(m.classifier_accuracy * 100).toFixed(1)}%`;
                document.getElementById('health-rain-acc').textContent = `${(m.rain_accuracy * 100).toFixed(1)}%`;
                document.getElementById('health-temp-mae').textContent = `${m.temp_mae.toFixed(1)}°C`;
                document.getElementById('health-humid-r2').textContent = m.humidity_r2.toFixed(3);
            }
        } catch (e) {
            console.log("Telemetry details failed to load", e);
        }
    }

    async function refreshHistory() {
        try {
            const response = await fetch('/api/history');
            const data = await response.json();
            
            if (data.status === 'success') {
                historyLogs = data.history;
                renderHistoryTable();
                renderTrendsChart();
            }
        } catch (err) {
            console.error("Failed to sync SQLite database logs", err);
        }
    }

    function renderHistoryTable() {
        const tbody = document.getElementById('history-table-body');
        tbody.innerHTML = '';

        if (historyLogs.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: var(--text-tertiary);">No simulations found in SQLite history.</td></tr>`;
            return;
        }

        historyLogs.forEach((row) => {
            const tr = document.createElement('tr');
            
            // Format state columns
            const badgeClass = row.predicted_condition.toLowerCase();
            let stateIcon = 'fa-sun';
            if (badgeClass === 'cloudy') stateIcon = 'fa-cloud';
            else if (badgeClass === 'rainy') stateIcon = 'fa-cloud-showers-heavy';
            else if (badgeClass === 'stormy') stateIcon = 'fa-cloud-bolt';

            tr.innerHTML = `
                <td>${row.timestamp}</td>
                <td><strong>${row.location}</strong></td>
                <td>${row.temperature.toFixed(1)}°C / ${row.humidity.toFixed(0)}%</td>
                <td>
                    <span class="condition-badge-table ${badgeClass}">
                        <i class="fa-solid ${stateIcon}"></i> ${row.predicted_condition}
                    </span>
                </td>
                <td><strong>${row.rain_probability.toFixed(0)}%</strong></td>
                <td>${row.tomorrow_temp.toFixed(1)}°C / ${row.tomorrow_humidity.toFixed(0)}%</td>
                <td>
                    <button class="delete-log-btn" data-id="${row.id}" title="Delete prediction log">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // Bind delete triggers
        document.querySelectorAll('.delete-log-btn').forEach((btn) => {
            btn.addEventListener('click', async (e) => {
                const logId = btn.getAttribute('data-id');
                if (confirm(`Delete prediction ID #${logId} from SQLite permanently?`)) {
                    try {
                        const res = await fetch('/api/history/delete', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ id: parseInt(logId) })
                        });
                        const data = await res.json();
                        if (data.status === 'success') {
                            refreshHistory();
                        }
                    } catch (e) {
                        alert("Delete transaction failed.");
                    }
                }
            });
        });
    }

    // ----------------------------------------------------
    // 8. CHART.JS GRAPHICAL ENGINE
    // ----------------------------------------------------
    
    function renderTrendsChart() {
        const canvas = document.getElementById('trends-chart');
        const noData = document.getElementById('no-chart-data');

        if (historyLogs.length === 0) {
            canvas.style.display = 'none';
            noData.style.display = 'flex';
            if (trendsChart) {
                trendsChart.destroy();
                trendsChart = null;
            }
            return;
        }

        canvas.style.display = 'block';
        noData.style.display = 'none';

        // Limit chart to last 12 predictions for elegant legibility (reverse to chronologic left-to-right)
        const subset = [...historyLogs].slice(0, 12).reverse();
        
        // Extract chart vectors
        const labels = subset.map(item => item.timestamp.split(' ')[1] || item.timestamp); // showing time only
        
        // Determine theme specific layout colors
        const textPrimary = currentTheme === 'dark' ? '#f8fafc' : '#0f172a';
        const gridColor = currentTheme === 'dark' ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)';

        let datasets = [];

        if (activeChartTab === 'temp') {
            // Tab 1: Temperatures & Dew Point
            datasets = [
                {
                    label: "Today's Temperature (°C)",
                    data: subset.map(item => item.temperature),
                    borderColor: '#fb923c', // orange
                    backgroundColor: 'rgba(251, 146, 60, 0.15)',
                    borderWidth: 2,
                    tension: 0.4,
                    fill: false,
                    yAxisID: 'y'
                },
                {
                    label: "Tomorrow's Predicted Temp (°C)",
                    data: subset.map(item => item.tomorrow_temp),
                    borderColor: '#f87171', // red
                    backgroundColor: 'rgba(248, 113, 113, 0.15)',
                    borderWidth: 2,
                    borderDash: [5, 5],
                    tension: 0.4,
                    fill: false,
                    yAxisID: 'y'
                },
                {
                    label: "Dew Point (°C)",
                    data: subset.map(item => item.dew_point),
                    borderColor: '#c084fc', // purple
                    backgroundColor: 'rgba(192, 132, 252, 0.05)',
                    borderWidth: 1.5,
                    tension: 0.4,
                    fill: true,
                    yAxisID: 'y'
                }
            ];
        } else {
            // Tab 2: Rain Probability and Cloud Covers
            datasets = [
                {
                    label: "Rain Probability (%)",
                    data: subset.map(item => item.rain_probability),
                    borderColor: '#38bdf8', // blue
                    backgroundColor: 'rgba(56, 189, 248, 0.25)',
                    borderWidth: 2.5,
                    tension: 0.4,
                    fill: true,
                    yAxisID: 'y'
                },
                {
                    label: "Cloud Cover (%)",
                    data: subset.map(item => item.cloud_cover),
                    borderColor: '#94a3b8', // Slate grey
                    backgroundColor: 'rgba(148, 163, 184, 0.05)',
                    borderWidth: 1.5,
                    tension: 0.4,
                    fill: false,
                    yAxisID: 'y'
                }
            ];
        }

        if (trendsChart) {
            // Refresh details in-place to avoid flashing
            trendsChart.data.labels = labels;
            trendsChart.data.datasets = datasets;
            trendsChart.options.scales.x.grid.color = gridColor;
            trendsChart.options.scales.y.grid.color = gridColor;
            trendsChart.options.scales.x.ticks.color = textPrimary;
            trendsChart.options.scales.y.ticks.color = textPrimary;
            trendsChart.options.plugins.legend.labels.color = textPrimary;
            trendsChart.update();
        } else {
            trendsChart = new Chart(canvas, {
                type: 'line',
                data: { labels, datasets },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'top',
                            labels: {
                                color: textPrimary,
                                font: { family: 'Inter', size: 10, weight: '500' }
                            }
                        },
                        tooltip: {
                            padding: 10,
                            borderRadius: 12,
                            titleFont: { family: 'Outfit', size: 12 },
                            bodyFont: { family: 'Inter', size: 11 }
                        }
                    },
                    scales: {
                        x: {
                            grid: { color: gridColor },
                            ticks: { color: textPrimary, font: { family: 'Inter', size: 9 } }
                        },
                        y: {
                            grid: { color: gridColor },
                            ticks: { color: textPrimary, font: { family: 'Inter', size: 9 } }
                        }
                    }
                }
            });
        }
    }

    function updateChartTheme() {
        if (!trendsChart) return;
        const textPrimary = currentTheme === 'dark' ? '#f8fafc' : '#0f172a';
        const gridColor = currentTheme === 'dark' ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)';
        
        trendsChart.options.scales.x.grid.color = gridColor;
        trendsChart.options.scales.y.grid.color = gridColor;
        trendsChart.options.scales.x.ticks.color = textPrimary;
        trendsChart.options.scales.y.ticks.color = textPrimary;
        trendsChart.options.plugins.legend.labels.color = textPrimary;
        trendsChart.update();
    }

    // Chart Tab buttons bindings
    tabTempBtn.addEventListener('click', () => {
        tabTempBtn.classList.add('active');
        tabRainBtn.classList.remove('active');
        activeChartTab = 'temp';
        renderTrendsChart();
    });

    tabRainBtn.addEventListener('click', () => {
        tabRainBtn.classList.add('active');
        tabTempBtn.classList.remove('active');
        activeChartTab = 'rain';
        renderTrendsChart();
    });

    // ----------------------------------------------------
    // 9. INITIAL ENGINE TRIGGER
    // ----------------------------------------------------
    startLiveClock();
    initTheme();
    loadTelemetryMetrics();
    refreshHistory();
});
