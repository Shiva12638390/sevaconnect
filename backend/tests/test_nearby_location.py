import pytest

from tests.conftest import auth_headers, login_as


@pytest.mark.asyncio
async def test_nearby_city_pincode_and_gps_searches_preserve_lat_lng_order(client):
    # 1. City search (Bengaluru) returns Bengaluru origin and events in [lat, lng] order
    city_res = await client.get("/api/events/nearby?city=Bengaluru&radius_km=25")
    assert city_res.status_code == 200, city_res.text
    city_data = city_res.json()
    assert city_data["origin"]["label"] == "Bengaluru"
    assert 12.8 <= city_data["origin"]["lat"] <= 13.2
    assert 77.4 <= city_data["origin"]["lng"] <= 77.8
    assert len(city_data["items"]) >= 1
    assert any("Bengaluru" in ev["title"] or ev["city"] == "Bengaluru" for ev in city_data["items"])

    # Verify serialized coordinates remain [lat, lng] for Leaflet (not swapped to [lng, lat])
    first_ev = city_data["items"][0]
    assert 6.0 <= first_ev["lat"] <= 37.0
    assert 68.0 <= first_ev["lng"] <= 97.0

    # 2. Pincode search (560077 North Bengaluru) resolves Bengaluru and finds Bengaluru lake event within 25km
    pin_res = await client.get("/api/events/nearby?pincode=560077&radius_km=25")
    assert pin_res.status_code == 200, pin_res.text
    pin_data = pin_res.json()
    assert pin_data["origin"]["label"] == "Bengaluru"
    assert abs(pin_data["origin"]["lat"] - 13.0623) < 0.01
    assert abs(pin_data["origin"]["lng"] - 77.6416) < 0.01
    assert len(pin_data["items"]) >= 1
    assert any(ev["city"] == "Bengaluru" for ev in pin_data["items"])

    # 3. GPS coordinate search (lat/lng near Bandra, Mumbai) finds Mumbai events and respects radius_km
    gps_res = await client.get("/api/events/nearby?lat=19.0434&lng=72.8195&radius_km=10")
    assert gps_res.status_code == 200, gps_res.text
    gps_data = gps_res.json()
    assert gps_data["origin"]["lat"] == pytest.approx(19.0434, abs=1e-4)
    assert gps_data["origin"]["lng"] == pytest.approx(72.8195, abs=1e-4)
    assert gps_data["origin"]["radius_km"] == 10.0
    assert len(gps_data["items"]) >= 1
    assert all(ev["city"] == "Mumbai" and ev["distance_km"] <= 10.0 for ev in gps_data["items"])

    # 4. Unsupported city/pincode returns 400 error instead of falling back to an arbitrary default city
    bad_res = await client.get("/api/events/nearby?city=NonExistentAtlantis&pincode=999999&radius_km=25")
    assert bad_res.status_code == 400

    # Ensure auth flow remains untouched
    volunteer = await login_as(client, "priya.sharma@example.org")
    me = await client.get("/api/volunteers/me", headers=auth_headers(volunteer["access_token"]))
    assert me.status_code == 200
