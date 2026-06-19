"""
Single source of truth for the appliances the system knows about.
Used by: dataset generator, model trainer, and the prediction API.
`id` and `icon` match the frontend so predictions render with the right labels/icons.
"""

# peak_w     : typical power draw when fully on (watts)
# on_hours   : hours of day the appliance is *likely* used (for the simulator)
# duty       : fraction of an active session the appliance actually pulls power
#              (cycling appliances like AC/fridge run a compressor on/off)
# sessions   : (min, max) number of usage sessions per day
# dur        : (min, max) session length in minutes
APPLIANCES = [
    {"id": "ac",     "name": "Air Conditioner",  "icon": "ac",     "peak_w": 1400, "on_hours": [(13, 17), (22, 24), (0, 2)], "duty": 0.65, "sessions": (1, 3), "dur": (90, 240)},
    {"id": "fridge", "name": "Refrigerator",      "icon": "fridge", "peak_w": 180,  "on_hours": [(0, 24)],                   "duty": 0.45, "sessions": (1, 1), "dur": (1440, 1440)},
    {"id": "geyser", "name": "Water Heater",      "icon": "geyser", "peak_w": 2000, "on_hours": [(6, 9), (19, 22)],          "duty": 0.90, "sessions": (1, 2), "dur": (15, 35)},
    {"id": "washer", "name": "Washing Machine",   "icon": "washer", "peak_w": 500,  "on_hours": [(8, 11), (17, 20)],         "duty": 0.70, "sessions": (0, 1), "dur": (40, 70)},
    {"id": "lights", "name": "Lights",            "icon": "lights", "peak_w": 220,  "on_hours": [(6, 8), (18, 24)],          "duty": 0.95, "sessions": (1, 2), "dur": (60, 300)},
    {"id": "tv",     "name": "TV & Media",        "icon": "tv",     "peak_w": 160,  "on_hours": [(8, 11), (19, 23)],         "duty": 0.98, "sessions": (1, 2), "dur": (45, 150)},
    {"id": "router", "name": "Router & Devices",  "icon": "router", "peak_w": 40,   "on_hours": [(0, 24)],                   "duty": 1.00, "sessions": (1, 1), "dur": (1440, 1440)},
]

APP_IDS = [a["id"] for a in APPLIANCES]
APP_BY_ID = {a["id"]: a for a in APPLIANCES}

# A device counts as "ON" in the UI if predicted draw exceeds this many watts.
ON_THRESHOLD_W = 25
