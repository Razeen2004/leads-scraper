// Where a lead's city sits on the dashboard map. A small built-in gazetteer (no outside lookups, so no place names leave the server):
// big cities first, then country centres as the fallback so a lead is never left off the map.
const C = {
  'london': [51.5, -0.1], 'manchester': [53.5, -2.2], 'dublin': [53.3, -6.3], 'new york': [40.7, -74], 'los angeles': [34.1, -118.2], 'chicago': [41.9, -87.6],
  'austin': [30.3, -97.7], 'miami': [25.8, -80.2], 'seattle': [47.6, -122.3], 'toronto': [43.7, -79.4], 'mexico city': [19.4, -99.1], 'são paulo': [-23.5, -46.6],
  'buenos aires': [-34.6, -58.4], 'bogotá': [4.7, -74.1], 'berlin': [52.5, 13.4], 'paris': [48.9, 2.4], 'madrid': [40.4, -3.7], 'amsterdam': [52.4, 4.9],
  'milan': [45.5, 9.2], 'stockholm': [59.3, 18.1], 'warsaw': [52.2, 21], 'istanbul': [41, 29], 'dubai': [25.2, 55.3], 'riyadh': [24.7, 46.7], 'lagos': [6.5, 3.4],
  'nairobi': [-1.3, 36.8], 'johannesburg': [-26.2, 28], 'cairo': [30, 31.2], 'mumbai': [19.1, 72.9], 'delhi': [28.6, 77.2], 'karachi': [24.9, 67], 'singapore': [1.35, 103.8],
  'jakarta': [-6.2, 106.8], 'bangkok': [13.8, 100.5], 'tokyo': [35.7, 139.7], 'seoul': [37.6, 127], 'shanghai': [31.2, 121.5], 'sydney': [-33.9, 151.2],
  'melbourne': [-37.8, 145], 'auckland': [-36.8, 174.8],
  'houston': [29.8, -95.4], 'dallas': [32.8, -96.8], 'san antonio': [29.4, -98.5], 'phoenix': [33.4, -112], 'san diego': [32.7, -117.2], 'san francisco': [37.8, -122.4],
  'denver': [39.7, -105], 'atlanta': [33.7, -84.4], 'boston': [42.4, -71.1], 'philadelphia': [40, -75.2], 'washington': [38.9, -77], 'las vegas': [36.2, -115.1],
  'detroit': [42.3, -83], 'minneapolis': [45, -93.3], 'orlando': [28.5, -81.4], 'tampa': [27.95, -82.5], 'charlotte': [35.2, -80.8], 'nashville': [36.2, -86.8],
  'vancouver': [49.3, -123.1], 'montreal': [45.5, -73.6], 'calgary': [51, -114.1], 'ottawa': [45.4, -75.7],
  'lahore': [31.5, 74.4], 'islamabad': [33.7, 73.1], 'rawalpindi': [33.6, 73], 'faisalabad': [31.4, 73.1], 'peshawar': [34, 71.5], 'quetta': [30.2, 67],
  'doha': [25.3, 51.5], 'abu dhabi': [24.5, 54.4], 'sharjah': [25.4, 55.5], 'kuwait city': [29.4, 48], 'manama': [26.2, 50.6], 'muscat': [23.6, 58.4], 'jeddah': [21.5, 39.2],
  'dhaka': [23.8, 90.4], 'kolkata': [22.6, 88.4], 'bengaluru': [13, 77.6], 'bangalore': [13, 77.6], 'chennai': [13.1, 80.3], 'hyderabad': [17.4, 78.5],
  'colombo': [6.9, 79.9], 'kuala lumpur': [3.1, 101.7], 'manila': [14.6, 121], 'hanoi': [21, 105.8], 'ho chi minh city': [10.8, 106.7], 'hong kong': [22.3, 114.2],
  'beijing': [39.9, 116.4], 'taipei': [25, 121.5], 'osaka': [34.7, 135.5],
  'brisbane': [-27.5, 153], 'perth': [-31.95, 115.9], 'adelaide': [-34.9, 138.6], 'hobart': [-42.9, 147.3], 'darwin': [-12.5, 130.8], 'canberra': [-35.3, 149.1],
  'gold coast': [-28, 153.4], 'newcastle': [-32.9, 151.8], 'wellington': [-41.3, 174.8],
  'rome': [41.9, 12.5], 'barcelona': [41.4, 2.2], 'lisbon': [38.7, -9.1], 'vienna': [48.2, 16.4], 'zurich': [47.4, 8.5], 'brussels': [50.8, 4.4], 'copenhagen': [55.7, 12.6],
  'oslo': [59.9, 10.8], 'helsinki': [60.2, 24.9], 'prague': [50.1, 14.4], 'budapest': [47.5, 19], 'athens': [38, 23.7], 'moscow': [55.8, 37.6], 'kyiv': [50.5, 30.5],
  'birmingham': [52.5, -1.9], 'glasgow': [55.9, -4.3], 'edinburgh': [55.95, -3.2], 'leeds': [53.8, -1.5],
  'tehran': [35.7, 51.4], 'baghdad': [33.3, 44.4], 'amman': [31.95, 35.9], 'beirut': [33.9, 35.5], 'tel aviv': [32.1, 34.8], 'casablanca': [33.6, -7.6], 'accra': [5.6, -0.2],
  'addis ababa': [9, 38.7], 'cape town': [-33.9, 18.4], 'durban': [-29.9, 31], 'lima': [-12, -77], 'santiago': [-33.4, -70.7], 'rio de janeiro': [-22.9, -43.2],
  'caracas': [10.5, -66.9], 'quito': [-0.2, -78.5], 'panama city': [9, -79.5], 'havana': [23.1, -82.4],
};
const COUNTRY = {
  'united states': [39, -98], 'usa': [39, -98], 'canada': [56, -96], 'mexico': [23.6, -102.5], 'brazil': [-10, -52], 'argentina': [-34, -64], 'colombia': [4, -73], 'chile': [-35, -71], 'peru': [-9, -75],
  'united kingdom': [54, -2], 'uk': [54, -2], 'ireland': [53, -8], 'france': [46.5, 2.5], 'germany': [51, 10], 'spain': [40, -4], 'italy': [42.5, 12.5], 'netherlands': [52.2, 5.3], 'poland': [52, 19],
  'sweden': [62, 15], 'norway': [61, 9], 'turkey': [39, 35], 'russia': [60, 90], 'ukraine': [49, 32], 'greece': [39, 22],
  'united arab emirates': [24.3, 54.3], 'uae': [24.3, 54.3], 'saudi arabia': [24, 45], 'qatar': [25.3, 51.2], 'kuwait': [29.3, 47.5], 'bahrain': [26, 50.5], 'oman': [21, 57], 'jordan': [31, 36.5],
  'israel': [31.5, 35], 'egypt': [27, 30], 'iran': [32.5, 54], 'iraq': [33, 43.5], 'morocco': [32, -6], 'nigeria': [9.5, 8], 'kenya': [0.5, 38], 'ghana': [7.9, -1], 'ethiopia': [9, 40], 'south africa': [-29, 24],
  'pakistan': [30, 70], 'india': [22, 79], 'bangladesh': [24, 90], 'sri lanka': [7.5, 80.7], 'china': [35, 103], 'japan': [36, 138], 'south korea': [36.5, 128], 'taiwan': [23.7, 121],
  'singapore': [1.35, 103.8], 'malaysia': [4, 109], 'indonesia': [-2, 118], 'thailand': [15, 101], 'vietnam': [16, 106], 'philippines': [12.5, 122],
  'australia': [-25.5, 134], 'new zealand': [-41, 173],
};
const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
// [lat, lon] for a city (or a country when the city is unknown), or null.
export function locate(city, country) {
  return C[norm(city)] || COUNTRY[norm(city)] || COUNTRY[norm(country)] || null;
}
