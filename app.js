const form = document.querySelector('#weather-form');
const cityInput = document.querySelector('#city-input');
const searchButton = document.querySelector('#search-button');
const statusMessage = document.querySelector('#status-message');
const emptyState = document.querySelector('#empty-state');
const weatherPanel = document.querySelector('#weather-panel');
const detailsCard = document.querySelector('#details-card');
const forecastCard = document.querySelector('#forecast-card');

const weatherCodes = new Map([
  [0, '☀️ Clear sky'],
  [1, '🌤️ Mainly clear'],
  [2, '⛅ Partly cloudy'],
  [3, '☁️ Overcast'],
  [45, '🌫️ Fog'],
  [48, '🌫️ Depositing rime fog'],
  [51, '🌦️ Light drizzle'],
  [53, '🌦️ Moderate drizzle'],
  [55, '🌧️ Dense drizzle'],
  [61, '🌧️ Slight rain'],
  [63, '🌧️ Moderate rain'],
  [65, '🌧️ Heavy rain'],
  [71, '🌨️ Slight snow'],
  [73, '🌨️ Moderate snow'],
  [75, '❄️ Heavy snow'],
  [80, '🌦️ Rain showers'],
  [81, '🌧️ Moderate showers'],
  [82, '⛈️ Violent showers'],
  [95, '⛈️ Thunderstorm'],
  [96, '⛈️ Thunderstorm with hail'],
  [99, '⛈️ Severe thunderstorm with hail']
]);

function setStatus(message, type = '') {
  statusMessage.textContent = message;
  statusMessage.className = `status-message ${type}`.trim();
}

function setLoading(isLoading) {
  searchButton.disabled = isLoading;
  searchButton.textContent = isLoading ? 'Loading…' : 'Search';
}

async function fetchJson(url, errorContext) {
  let response;

  try {
    response = await fetch(url);
  } catch (error) {
    throw new Error(`${errorContext}: network connection failed. Please check your internet connection.`);
  }

  if (!response.ok) {
    throw new Error(`${errorContext}: server returned ${response.status} ${response.statusText}.`);
  }

  try {
    return await response.json();
  } catch (error) {
    throw new Error(`${errorContext}: response was not valid JSON.`);
  }
}

async function getCityCoordinates(cityName) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=1&language=en&format=json`;
  const data = await fetchJson(url, 'Unable to search for that city');

  if (!data.results || data.results.length === 0) {
    throw new Error(`No matching city found for “${cityName}”. Try a larger nearby city or include a country name.`);
  }

  const [city] = data.results;
  return {
    name: city.name,
    country: city.country,
    admin1: city.admin1,
    latitude: city.latitude,
    longitude: city.longitude,
    timezone: city.timezone
  };
}

async function getWeather(location) {
  const params = new URLSearchParams({
    latitude: location.latitude,
    longitude: location.longitude,
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    timezone: 'auto',
    forecast_days: '3'
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  return fetchJson(url, 'Unable to fetch weather data');
}

function formatDate(isoDate) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  }).format(new Date(`${isoDate}T12:00:00`));
}

function renderDetails(location, weather) {
  const current = weather.current;
  const units = weather.current_units;

  const nestedDetails = [
    ['Latitude / Longitude', `${location.latitude.toFixed(3)}, ${location.longitude.toFixed(3)}`],
    ['Timezone', weather.timezone || location.timezone || 'Unavailable'],
    ['Observation Time', current.time ? new Date(current.time).toLocaleString() : 'Unavailable'],
    ['Precipitation', `${current.precipitation ?? '—'} ${units.precipitation ?? ''}`],
    ['Wind Direction', `${current.wind_direction_10m ?? '—'}${units.wind_direction_10m ?? '°'}`],
    ['Weather Code', `${current.weather_code ?? '—'} (${weatherCodes.get(current.weather_code) || 'Unknown condition'})`]
  ];

  document.querySelector('#json-details').innerHTML = nestedDetails
    .map(([label, value]) => `
      <div class="json-row">
        <span>${label}</span>
        <span>${value}</span>
      </div>
    `)
    .join('');
}

function renderForecast(weather) {
  const daily = weather.daily;
  const units = weather.daily_units;

  document.querySelector('#forecast-days').innerHTML = daily.time
    .map((date, index) => {
      const condition = weatherCodes.get(daily.weather_code[index]) || 'Forecast unavailable';
      return `
        <div class="forecast-day">
          <span class="date">${formatDate(date)} · ${condition}</span>
          <span class="high">${Math.round(daily.temperature_2m_max[index])}${units.temperature_2m_max}</span>
          <span class="low">${Math.round(daily.temperature_2m_min[index])}${units.temperature_2m_min}</span>
        </div>
      `;
    })
    .join('');
}

function renderWeather(location, weather) {
  const current = weather.current;
  const units = weather.current_units;
  const region = [location.admin1, location.country].filter(Boolean).join(', ');

  document.querySelector('#location-name').textContent = location.name;
  document.querySelector('#location-meta').textContent = region || 'Location found';
  document.querySelector('#temperature').textContent = `${Math.round(current.temperature_2m)}${units.temperature_2m}`;
  document.querySelector('#condition').textContent = weatherCodes.get(current.weather_code) || 'Weather condition unavailable';
  document.querySelector('#humidity').textContent = `${current.relative_humidity_2m}${units.relative_humidity_2m}`;
  document.querySelector('#wind-speed').textContent = `${Math.round(current.wind_speed_10m)} ${units.wind_speed_10m}`;
  document.querySelector('#feels-like').textContent = `${Math.round(current.apparent_temperature)}${units.apparent_temperature}`;
  document.querySelector('#pressure').textContent = `${Math.round(current.pressure_msl)} ${units.pressure_msl}`;

  renderDetails(location, weather);
  renderForecast(weather);

  emptyState.classList.add('hidden');
  weatherPanel.classList.remove('hidden');
  detailsCard.classList.remove('hidden');
  forecastCard.classList.remove('hidden');
}

async function handleSearch(event) {
  event.preventDefault();
  const cityName = cityInput.value.trim();

  if (!cityName) {
    setStatus('Please enter a city name before searching.', 'error');
    cityInput.focus();
    return;
  }

  setLoading(true);
  setStatus(`Searching live weather for ${cityName}…`);

  try {
    const location = await getCityCoordinates(cityName);
    const weather = await getWeather(location);
    renderWeather(location, weather);
    setStatus(`Updated with live weather for ${location.name}, ${location.country}.`, 'success');
  } catch (error) {
    setStatus(error.message, 'error');
  } finally {
    setLoading(false);
  }
}

form.addEventListener('submit', handleSearch);

window.addEventListener('DOMContentLoaded', () => {
  cityInput.value = 'New York';
  form.requestSubmit();
});
