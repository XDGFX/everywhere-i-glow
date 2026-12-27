/** Made-up trips for the store pictures: more of them than the demo page has, so there is plenty to see. */
const at = (name: string, country: string, lat: number, lon: number, stay: number, faint = false) =>
  ({ id: name, name, country, lat, lon, stay, ...(faint && { faint }) });
export const storeLights = [
  at("Sydney", "AUS", -33.87, 151.21, 5), at("Melbourne", "AUS", -37.81, 144.96, 4), at("Perth", "AUS", -31.95, 115.86, 2), at("Cairns", "AUS", -16.92, 145.77, 2),
  at("Hobart", "AUS", -42.88, 147.33, 2), at("Adelaide", "AUS", -34.93, 138.6, 2), at("Alice Springs", "AUS", -23.7, 133.88, 1), at("Darwin", "AUS", -12.46, 130.84, 2),
  at("Queenstown", "NZL", -45.03, 168.66, 3), at("Auckland", "NZL", -36.85, 174.76, 2),
  at("Tokyo", "JPN", 35.69, 139.69, 4), at("Kyoto", "JPN", 35.01, 135.77, 2), at("Sapporo", "JPN", 43.06, 141.35, 2), at("Fukuoka", "JPN", 33.6, 130.41, 1),
  at("Hanoi", "VNM", 21.02, 105.84, 2), at("Ho Chi Minh City", "VNM", 10.82, 106.63, 2), at("Bangkok", "THA", 13.75, 100.5, 2), at("Chiang Mai", "THA", 18.79, 98.98, 3),
  at("Denpasar", "IDN", -8.65, 115.22, 3), at("Singapore", "SGP", 1.29, 103.85, 0), at("Dubai", "ARE", 25.07, 55.17, 0), at("Kathmandu", "NPL", 27.7, 85.32, 2),
  at("London", "GBR", 51.51, -0.13, 5), at("Edinburgh", "GBR", 55.95, -3.19, 2), at("Cardiff", "GBR", 51.48, -3.18, 1), at("Dublin", "IRL", 53.33, -6.25, 2),
  at("Paris", "FRA", 48.85, 2.35, 2), at("Lyon", "FRA", 45.75, 4.85, 2), at("Rome", "ITA", 41.89, 12.51, 3), at("Palermo", "ITA", 38.12, 13.34, 2), at("Milan", "ITA", 45.46, 9.19, 1),
  at("Berlin", "DEU", 52.52, 13.41, 3), at("Lisbon", "PRT", 38.73, -9.15, 2), at("Barcelona", "ESP", 41.39, 2.16, 2), at("Sevilla", "ESP", 37.39, -5.99, 2),
  at("Reykjavik", "ISL", 64.14, -21.9, 2), at("Bergen", "NOR", 60.39, 5.32, 2), at("Athens", "GRC", 37.98, 23.73, 2), at("Geneva", "CHE", 46.2, 6.15, 1),
  at("Marrakesh", "MAR", 31.63, -8, 2), at("Cairo", "EGY", 30.06, 31.25, 2), at("Nairobi", "KEN", -1.28, 36.82, 2), at("Cape Town", "ZAF", -33.93, 18.42, 2),
  at("New York City", "USA", 40.71, -74.01, 2), at("San Francisco", "USA", 37.77, -122.42, 2), at("Chicago", "USA", 41.88, -87.63, 2, true), at("Vancouver", "CAN", 49.25, -123.12, 3),
  at("Mexico City", "MEX", 19.43, -99.13, 2), at("Lima", "PER", -12.04, -77.03, 1), at("Cusco", "PER", -13.53, -71.97, 2), at("Santiago", "CHL", -33.46, -70.65, 1), at("Buenos Aires", "ARG", -34.61, -58.38, 2),
];
