import math

CITY_COORDS: dict[str, tuple[float, float, str]] = {
    "new delhi": (28.6139, 77.2090, "New Delhi"),
    "delhi": (28.6139, 77.2090, "New Delhi"),
    "gurugram": (28.4595, 77.0266, "Gurugram"),
    "gurgaon": (28.4595, 77.0266, "Gurugram"),
    "noida": (28.5355, 77.3910, "Noida"),
    "faridabad": (28.4089, 77.3178, "Faridabad"),
    "ghaziabad": (28.6692, 77.4538, "Ghaziabad"),
    "mumbai": (19.0760, 72.8777, "Mumbai"),
    "thane": (19.2183, 72.9781, "Thane"),
    "navi mumbai": (19.0330, 73.0297, "Navi Mumbai"),
    "pune": (18.5204, 73.8567, "Pune"),
    "bengaluru": (12.9716, 77.5946, "Bengaluru"),
    "bangalore": (12.9716, 77.5946, "Bengaluru"),
    "hyderabad": (17.3850, 78.4867, "Hyderabad"),
    "chennai": (13.0827, 80.2707, "Chennai"),
    "kolkata": (22.5726, 88.3639, "Kolkata"),
    "jaipur": (26.9124, 75.7873, "Jaipur"),
    "ahmedabad": (23.0225, 72.5714, "Ahmedabad"),
    "lucknow": (26.8467, 80.9462, "Lucknow"),
    "chandigarh": (30.7333, 76.7794, "Chandigarh"),
    "bhopal": (23.2599, 77.4126, "Bhopal"),
    "indore": (22.7196, 75.8577, "Indore"),
    "patna": (25.5941, 85.1376, "Patna"),
    "kochi": (9.9312, 76.2673, "Kochi"),
    "coimbatore": (11.0168, 76.9558, "Coimbatore"),
    "mysuru": (12.2958, 76.6394, "Mysuru"),
    "surat": (21.1702, 72.8311, "Surat"),
    "nagpur": (21.1458, 79.0882, "Nagpur"),
    "visakhapatnam": (17.6868, 83.2185, "Visakhapatnam"),
    "bhubaneswar": (20.2961, 85.8245, "Bhubaneswar"),
}

PINCODE_COORDS: dict[str, tuple[float, float, str]] = {
    "110001": (28.6289, 77.2195, "New Delhi"),
    "110016": (28.5494, 77.2001, "New Delhi"),
    "110024": (28.5677, 77.2433, "New Delhi"),
    "110075": (28.5921, 77.0460, "Dwarka, New Delhi"),
    "122001": (28.4595, 77.0266, "Gurugram"),
    "122002": (28.4817, 77.0906, "Gurugram"),
    "201301": (28.5700, 77.3200, "Noida"),
    "201309": (28.6095, 77.3645, "Noida"),
    "121001": (28.4089, 77.3178, "Faridabad"),
    "400001": (18.9388, 72.8354, "Mumbai"),
    "400050": (19.0596, 72.8295, "Bandra, Mumbai"),
    "400070": (19.0728, 72.8826, "Kurla, Mumbai"),
    "400601": (19.2183, 72.9781, "Thane"),
    "411001": (18.5204, 73.8567, "Pune"),
    "560001": (12.9716, 77.5946, "Bengaluru"),
    "560034": (12.9279, 77.6271, "Koramangala, Bengaluru"),
    "560077": (13.0623, 77.6416, "Bengaluru"),
    "560100": (12.8452, 77.6602, "Electronic City, Bengaluru"),
    "500001": (17.3850, 78.4867, "Hyderabad"),
    "600001": (13.0827, 80.2707, "Chennai"),
    "700001": (22.5726, 88.3639, "Kolkata"),
    "302001": (26.9124, 75.7873, "Jaipur"),
    "380001": (23.0225, 72.5714, "Ahmedabad"),
    "226001": (26.8467, 80.9462, "Lucknow"),
}


def make_geojson_point(lat: float, lng: float) -> dict:
    return {"type": "Point", "coordinates": [float(lng), float(lat)]}


def extract_lat_lng(location: dict | None) -> tuple[float, float] | None:
    if not location or "coordinates" not in location:
        return None
    coords = location["coordinates"]
    if len(coords) != 2:
        return None
    lng, lat = float(coords[0]), float(coords[1])
    return lat, lng


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def geocode_fallback(city: str | None = None, pincode: str | None = None) -> tuple[float, float, str] | None:
    if pincode:
        clean_pin = pincode.strip()
        if clean_pin in PINCODE_COORDS:
            return PINCODE_COORDS[clean_pin]
        # Regional 3-digit prefix fallback
        prefix_map = {
            "110": (28.6139, 77.2090, "New Delhi"),
            "122": (28.4595, 77.0266, "Gurugram"),
            "121": (28.4089, 77.3178, "Faridabad"),
            "160": (30.7333, 76.7794, "Chandigarh"),
            "201": (28.5355, 77.3910, "Noida"),
            "226": (26.8467, 80.9462, "Lucknow"),
            "302": (26.9124, 75.7873, "Jaipur"),
            "380": (23.0225, 72.5714, "Ahmedabad"),
            "395": (21.1702, 72.8311, "Surat"),
            "400": (19.0760, 72.8777, "Mumbai"),
            "411": (18.5204, 73.8567, "Pune"),
            "440": (21.1458, 79.0882, "Nagpur"),
            "452": (22.7196, 75.8577, "Indore"),
            "462": (23.2599, 77.4126, "Bhopal"),
            "500": (17.3850, 78.4867, "Hyderabad"),
            "530": (17.6868, 83.2185, "Visakhapatnam"),
            "560": (12.9716, 77.5946, "Bengaluru"),
            "570": (12.2958, 76.6394, "Mysuru"),
            "600": (13.0827, 80.2707, "Chennai"),
            "641": (11.0168, 76.9558, "Coimbatore"),
            "682": (9.9312, 76.2673, "Kochi"),
            "700": (22.5726, 88.3639, "Kolkata"),
            "751": (20.2961, 85.8245, "Bhubaneswar"),
            "800": (25.5941, 85.1376, "Patna"),
        }
        if len(clean_pin) >= 3 and clean_pin[:3] in prefix_map:
            return prefix_map[clean_pin[:3]]

    if city:
        clean_city = city.strip().lower()
        if clean_city in CITY_COORDS:
            return CITY_COORDS[clean_city]
        for key, val in CITY_COORDS.items():
            if key in clean_city or clean_city in key:
                return val

    return None
