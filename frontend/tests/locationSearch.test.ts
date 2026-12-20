import assert from "node:assert/strict";
import test from "node:test";
import {
  buildInitialSearchLocation,
  clearLocationSearchCache,
  computeRadiusCircleBounds,
  DEFAULT_SEARCH_LOCATION,
  formatStructuredAddressLine,
  geocodeCity,
  geocodePincode,
  geoJsonPointToLatLng,
  isValidLatLng,
  latLngToGeoJsonCoordinates,
  resolveManualLocation,
  resolvePincodeCitySync,
  reverseGeocodeCoords,
  reverseGeocodeStructured,
  searchIndiaLocationsAutocomplete,
  verifyAndSuggestCity,
  type FetchLike
} from "../src/lib/locationSearch.ts";

test("city search geocodes known and Nominatim cities and populates label + both inputs", async () => {
  const bengaluru = await geocodeCity("Bengaluru");
  assert.equal(bengaluru.city, "Bengaluru");
  assert.equal(bengaluru.label, "Bengaluru");
  assert.equal(bengaluru.pincode, "560001");
  assert.equal(bengaluru.source, "city");
  assert.ok(Math.abs(bengaluru.lat - 12.9716) < 0.01);
  assert.ok(Math.abs(bengaluru.lng - 77.5946) < 0.01);

  const mockFetcher: FetchLike = async () => ({
    ok: true,
    json: async () => [
      {
        lat: "12.2958",
        lon: "76.6394",
        address: { city: "Mysuru", postcode: "570001" }
      }
    ]
  });
  const mysuru = await geocodeCity("Mysuru", mockFetcher);
  assert.equal(mysuru.city, "Mysuru");
  assert.equal(mysuru.label, "Mysuru");
  assert.equal(mysuru.pincode, "570001");
  assert.equal(mysuru.lat, 12.2958);
  assert.equal(mysuru.lng, 76.6394);
});

test("pincode search resolves 560077 to North Bengaluru and syncs city + label", async () => {
  const res = await resolveManualLocation({
    cityInput: "New Delhi",
    pincodeInput: "560077",
    preferredField: "pincode"
  });
  assert.equal(res.city, "Bengaluru");
  assert.equal(res.label, "Bengaluru");
  assert.equal(res.pincode, "560077");
  assert.equal(res.source, "pincode");
  // Must be in northern Bengaluru (~13.06N, 77.64E), not New Delhi (28.61N) or Penukonda (~14.08N)
  assert.ok(res.lat > 12.8 && res.lat < 13.2, `Expected Bengaluru lat, got ${res.lat}`);
  assert.ok(res.lng > 77.4 && res.lng < 77.8, `Expected Bengaluru lng, got ${res.lng}`);

  // Switching back to a different city overrides the stale pincode
  const mumbai = await resolveManualLocation({
    cityInput: "Mumbai",
    pincodeInput: "560077",
    preferredField: "city"
  });
  assert.equal(mumbai.city, "Mumbai");
  assert.equal(mumbai.label, "Mumbai");
  assert.equal(mumbai.pincode, "400001");
  assert.equal(mumbai.source, "city");
});

test("GPS reverse geocode updates coordinates, label, city and pincode", async () => {
  const mockReverse: FetchLike = async () => ({
    ok: true,
    json: async () => ({
      lat: "12.9279",
      lon: "77.6271",
      address: {
        suburb: "Koramangala",
        city: "Bengaluru",
        postcode: "560034"
      }
    })
  });

  const gpsRes = await reverseGeocodeCoords(12.9279, 77.6271, mockReverse);
  assert.equal(gpsRes.lat, 12.9279);
  assert.equal(gpsRes.lng, 77.6271);
  assert.equal(gpsRes.city, "Bengaluru");
  assert.equal(gpsRes.pincode, "560034");
  assert.equal(gpsRes.label, "Koramangala, Bengaluru");
  assert.equal(gpsRes.source, "gps");

  // Offline GPS fallback near known city still syncs label & city without external API
  const offlineMock: FetchLike = async () => {
    throw new Error("Network offline");
  };
  const offlineGps = await reverseGeocodeCoords(19.0596, 72.8295, offlineMock);
  assert.equal(offlineGps.city, "Mumbai");
  assert.equal(offlineGps.source, "gps");
});

test("failed geocoding throws explicit error without silently returning default", async () => {
  const emptyNominatim: FetchLike = async () => ({
    ok: true,
    json: async () => []
  });

  await assert.rejects(
    () => geocodeCity("AtlantisNonExistentCity", emptyNominatim),
    /Could not find location/
  );
  await assert.rejects(
    () => geocodePincode("999999", emptyNominatim),
    /Invalid 6-digit Indian pincode/
  );
  await assert.rejects(
    () => geocodePincode("abc12", emptyNominatim),
    /Invalid 6-digit Indian pincode/
  );
});

test("coordinate order conversion between GeoJSON [lng, lat] and Leaflet [lat, lng] + bounds", () => {
  const geoJsonCoords = latLngToGeoJsonCoordinates(13.0623, 77.6416);
  assert.deepEqual(geoJsonCoords, [77.6416, 13.0623]);

  const leafletLatLng = geoJsonPointToLatLng(geoJsonCoords);
  assert.deepEqual(leafletLatLng, [13.0623, 77.6416]);

  assert.equal(isValidLatLng(13.0623, 77.6416), true);
  assert.equal(isValidLatLng(NaN, 77.6416), false);
  assert.equal(isValidLatLng(95, 77.6416), false);

  const bounds5km = computeRadiusCircleBounds(12.9716, 77.5946, 5);
  const bounds25km = computeRadiusCircleBounds(12.9716, 77.5946, 25);
  assert.ok(bounds25km[1][0] - bounds25km[0][0] > bounds5km[1][0] - bounds5km[0][0]);
  assert.ok(bounds25km[1][1] - bounds25km[0][1] > bounds5km[1][1] - bounds5km[0][1]);

  const initial = buildInitialSearchLocation(null);
  assert.deepEqual(initial, DEFAULT_SEARCH_LOCATION);

  const pinCity = resolvePincodeCitySync("560001");
  assert.equal(pinCity?.city, "Bengaluru");
  assert.equal(verifyAndSuggestCity("Bengluru")?.suggestedCity, "Bengaluru");
  assert.equal(verifyAndSuggestCity("Banglore")?.suggestedCity, "Bengaluru");
  assert.equal(verifyAndSuggestCity("Mumbai", "560001")?.suggestedCity, "Bengaluru");
  assert.equal(verifyAndSuggestCity("Bengaluru", "560001"), null);
});

test("India autocomplete parses Photon, falls back to Nominatim, filters non-India, and caches", async () => {
  clearLocationSearchCache();

  let fetchCalls = 0;
  const photonMock: FetchLike = async (url) => {
    fetchCalls += 1;
    const str = String(url);
    assert.match(str, /photon\.komoot\.io/);
    assert.match(str, /bbox=68\.1/);
    return {
      ok: true,
      json: async () => ({
        features: [
          {
            geometry: { coordinates: [77.6271, 12.9279] },
            properties: {
              countrycode: "IN",
              name: "Forum Mall",
              street: "Hosur Road",
              suburb: "Koramangala",
              city: "Bengaluru",
              state: "Karnataka",
              postcode: "560034"
            }
          },
          {
            geometry: { coordinates: [-0.1276, 51.5072] },
            properties: {
              countrycode: "GB",
              city: "London"
            }
          }
        ]
      })
    };
  };

  const results = await searchIndiaLocationsAutocomplete("Koramangala", photonMock);
  assert.equal(results.length, 1);
  assert.equal(results[0].city, "Bengaluru");
  assert.equal(results[0].area, "Koramangala");
  assert.equal(results[0].state, "Karnataka");
  assert.equal(results[0].pincode, "560034");
  assert.equal(results[0].landmark, "Forum Mall");

  // Second call hits in-memory cache without invoking fetcher
  const cachedResults = await searchIndiaLocationsAutocomplete("koramangala", photonMock);
  assert.equal(cachedResults.length, 1);
  assert.equal(fetchCalls, 1);

  // Photon error falls back to Nominatim (countrycodes=in)
  clearLocationSearchCache();
  const fallbackFetcher: FetchLike = async (url) => {
    const str = String(url);
    if (str.includes("photon.komoot.io")) {
      throw new Error("Photon down");
    }
    assert.match(str, /countrycodes=in/);
    return {
      ok: true,
      json: async () => [
        {
          lat: "28.6304",
          lon: "77.2177",
          address: {
            road: "Janpath",
            suburb: "Connaught Place",
            city: "New Delhi",
            state: "Delhi",
            postcode: "110001",
            country_code: "in"
          }
        }
      ]
    };
  };
  const nomResults = await searchIndiaLocationsAutocomplete("Connaught", fallbackFetcher);
  assert.equal(nomResults.length, 1);
  assert.equal(nomResults[0].city, "New Delhi");
  assert.equal(nomResults[0].street, "Janpath");
});

test("reverseGeocodeStructured parses house/street/area/city/state/pincode and falls back offline", async () => {
  clearLocationSearchCache();

  const mockRev: FetchLike = async () => ({
    ok: true,
    json: async () => ({
      lat: "12.9716",
      lon: "77.5946",
      address: {
        house_number: "42",
        building: "Seva Bhavan",
        road: "MG Road",
        suburb: "Ashok Nagar",
        city: "Bengaluru",
        state: "Karnataka",
        postcode: "560001",
        amenity: "Cubbon Park"
      }
    })
  });

  const structured = await reverseGeocodeStructured(12.9716, 77.5946, mockRev);
  assert.equal(structured.house_building, "42 Seva Bhavan");
  assert.equal(structured.street, "MG Road");
  assert.equal(structured.area, "Ashok Nagar");
  assert.equal(structured.city, "Bengaluru");
  assert.equal(structured.state, "Karnataka");
  assert.equal(structured.pincode, "560001");
  assert.equal(structured.landmark, "Cubbon Park");
  assert.match(formatStructuredAddressLine(structured), /42 Seva Bhavan, MG Road, Ashok Nagar/);

  clearLocationSearchCache();
  const offlineMock: FetchLike = async () => {
    throw new Error("Offline");
  };
  const offlineStructured = await reverseGeocodeStructured(12.9279, 77.6271, offlineMock);
  assert.equal(offlineStructured.city, "Bengaluru");
  assert.equal(offlineStructured.area, "Koramangala");
  assert.equal(offlineStructured.pincode, "560034");
});
