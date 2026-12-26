"""Master data: commodities, categories, basket weights, markets and name aliases.
Used by the cleaning step (canonical names) and by the analytics (categories / weights)."""

# name, category, group(for UI pill), std_unit, wholesale?, retail?, basket weight (%), source units
COMMODITIES = [
    ("Tomato",        "Vegetables",   "Produce", "kg",     True,  True,  8),
    ("Onion",         "Vegetables",   "Produce", "kg",     True,  True,  8),
    ("Potato",        "Vegetables",   "Produce", "kg",     True,  True,  8),
    ("Banana",        "Fruits",       "Produce", "kg",     True,  True,  5),
    ("Apple",         "Fruits",       "Produce", "kg",     True,  True,  5),
    ("Rice",          "Cereals",      "Grains",  "kg",     True,  True,  20),
    ("Wheat",         "Cereals",      "Grains",  "kg",     True,  True,  12),
    ("Tur Dal",       "Pulses",       "Grains",  "kg",     True,  True,  8),
    ("Milk",          "Dairy & Eggs", "Dairy",   "litre",  False, True,  10),
    ("Egg",           "Dairy & Eggs", "Dairy",   "dozen",  False, True,  4),
    ("Groundnut Oil", "Oils & Spices","Oils",    "kg",     False, True,  6),
    ("Sunflower Oil", "Oils & Spices","Oils",    "kg",     False, True,  6),
]
# ---- Extended Tamil Nadu range (appended so the original 12 keep their IDs and values) ----
# name, category, group, base INR/kg (Jan-2024, simulated level), annual drift, seasonal amplitude, peak day-of-year, daily volatility,
# rain sensitivity, retail markup, variety, typical daily arrivals (tonnes/market)
EXTENDED = [
    # Vegetables
    ("Small Onion", "Vegetables", "Produce", 55, .06, .25, 300, .020, .08, 1.35, "Sambar", 40), ("Brinjal", "Vegetables", "Produce", 28, .04, .20, 200, .025, .15, 1.50, "Local", 35),
    ("Ladies Finger", "Vegetables", "Produce", 38, .04, .18, 150, .022, .12, 1.50, "Local", 25), ("Drumstick", "Vegetables", "Produce", 60, .05, .45, 350, .040, .10, 1.50, "PKM", 12),
    ("Cabbage", "Vegetables", "Produce", 18, .03, .25, 320, .025, .12, 1.50, "Local", 45), ("Cauliflower", "Vegetables", "Produce", 28, .03, .30, 350, .030, .10, 1.50, "Local", 25),
    ("Carrot", "Vegetables", "Produce", 42, .05, .20, 330, .020, .10, 1.40, "Ooty", 40), ("Beans", "Vegetables", "Produce", 55, .05, .30, 340, .030, .15, 1.50, "Local", 25),
    ("Beetroot", "Vegetables", "Produce", 32, .04, .15, 330, .018, .08, 1.45, "Ooty", 25), ("Bitter Gourd", "Vegetables", "Produce", 40, .04, .18, 150, .022, .10, 1.50, "Local", 15),
    ("Bottle Gourd", "Vegetables", "Produce", 22, .03, .15, 150, .020, .08, 1.50, "Local", 20), ("Snake Gourd", "Vegetables", "Produce", 30, .03, .15, 150, .020, .08, 1.50, "Local", 12),
    ("Ridge Gourd", "Vegetables", "Produce", 38, .04, .18, 160, .022, .10, 1.50, "Local", 12), ("Pumpkin", "Vegetables", "Produce", 20, .03, .12, 200, .015, .05, 1.50, "Local", 30),
    ("Ash Gourd", "Vegetables", "Produce", 18, .03, .10, 200, .015, .04, 1.50, "Local", 25), ("Cucumber", "Vegetables", "Produce", 25, .03, .20, 120, .020, .08, 1.50, "Local", 25),
    ("Capsicum", "Vegetables", "Produce", 55, .04, .20, 340, .025, .10, 1.45, "Green", 12), ("Green Chilli", "Vegetables", "Produce", 48, .05, .35, 330, .035, .12, 1.50, "Local", 15),
    ("Raw Banana", "Vegetables", "Produce", 30, .04, .10, 150, .012, .03, 1.40, "Nendran", 25), ("Cluster Beans", "Vegetables", "Produce", 45, .04, .20, 150, .025, .10, 1.50, "Local", 10),
    ("Radish", "Vegetables", "Produce", 22, .03, .15, 340, .018, .07, 1.50, "White", 20), ("Sweet Potato", "Vegetables", "Produce", 35, .04, .10, 330, .015, .03, 1.40, "Local", 15),
    ("Elephant Yam", "Vegetables", "Produce", 48, .04, .12, 250, .015, .04, 1.40, "Local", 10), ("Tapioca", "Vegetables", "Produce", 22, .03, .08, 200, .012, .02, 1.40, "Local", 45),
    ("Ginger", "Vegetables", "Produce", 90, .06, .30, 320, .025, .04, 1.35, "Fresh", 10), ("Garlic", "Vegetables", "Produce", 220, .07, .25, 340, .020, .02, 1.30, "Ooty", 8),
    ("Coriander Leaves", "Vegetables", "Produce", 40, .04, .35, 340, .040, .12, 1.60, "Local", 10), ("Spinach", "Vegetables", "Produce", 28, .03, .20, 340, .030, .10, 1.60, "Keerai", 12),
    ("Lemon", "Vegetables", "Produce", 70, .05, .40, 100, .035, .05, 1.50, "Local", 8), ("Green Peas", "Vegetables", "Produce", 85, .05, .35, 350, .030, .05, 1.45, "Local", 8),
    ("Raw Mango", "Vegetables", "Produce", 40, .04, .50, 100, .040, .05, 1.50, "Local", 10),
    # Fruits
    ("Mango", "Fruits", "Produce", 70, .05, .45, 125, .030, .03, 1.40, "Banganapalli", 25), ("Orange", "Fruits", "Produce", 60, .04, .20, 340, .012, .02, 1.35, "Nagpur", 20),
    ("Sweet Lime", "Fruits", "Produce", 55, .04, .20, 200, .014, .02, 1.35, "Mosambi", 15), ("Grapes", "Fruits", "Produce", 85, .04, .20, 60, .012, .01, 1.35, "Seedless", 18),
    ("Pomegranate", "Fruits", "Produce", 130, .05, .12, 300, .010, .01, 1.30, "Bhagwa", 15), ("Papaya", "Fruits", "Produce", 28, .03, .10, 200, .012, .03, 1.40, "Local", 25),
    ("Guava", "Fruits", "Produce", 45, .04, .20, 330, .014, .03, 1.40, "Local", 15), ("Watermelon", "Fruits", "Produce", 18, .03, .50, 90, .020, .02, 1.50, "Local", 50),
    ("Pineapple", "Fruits", "Produce", 38, .04, .20, 150, .012, .02, 1.40, "Queen", 12), ("Sapota", "Fruits", "Produce", 55, .04, .15, 200, .012, .02, 1.40, "Cricket Ball", 10),
    ("Jackfruit", "Fruits", "Produce", 35, .04, .40, 130, .020, .02, 1.50, "Local", 12), ("Muskmelon", "Fruits", "Produce", 30, .03, .40, 100, .020, .02, 1.50, "Local", 15),
    # Cereals & millets
    ("Ponni Rice", "Cereals", "Grains", 48, .06, .02, 330, .003, .0, 1.18, "Raw", 100), ("Idli Rice", "Cereals", "Grains", 42, .06, .02, 330, .003, .0, 1.18, "Parboiled", 60),
    ("Ragi", "Cereals", "Grains", 36, .06, .05, 300, .006, .0, 1.20, "Finger Millet", 30), ("Bajra", "Cereals", "Grains", 30, .05, .05, 300, .005, .0, 1.20, "Pearl Millet", 25),
    ("Jowar", "Cereals", "Grains", 38, .05, .05, 300, .005, .0, 1.20, "Sorghum", 25), ("Maize", "Cereals", "Grains", 24, .04, .08, 280, .006, .0, 1.20, "Yellow", 60),
    ("Foxtail Millet", "Cereals", "Grains", 62, .06, .04, 300, .006, .0, 1.25, "Thinai", 10), ("Little Millet", "Cereals", "Grains", 66, .06, .04, 300, .006, .0, 1.25, "Samai", 8),
    ("Kodo Millet", "Cereals", "Grains", 60, .06, .04, 300, .006, .0, 1.25, "Varagu", 8),
    # Pulses
    ("Moong Dal", "Pulses", "Grains", 115, .06, .04, 300, .005, .0, 1.15, "Split", 20), ("Urad Dal", "Pulses", "Grains", 125, .07, .05, 300, .006, .0, 1.15, "Split", 20),
    ("Chana Dal", "Pulses", "Grains", 82, .05, .05, 300, .005, .0, 1.15, "Split", 25), ("Masoor Dal", "Pulses", "Grains", 78, .05, .04, 300, .005, .0, 1.15, "Split", 15),
    ("Horse Gram", "Pulses", "Grains", 70, .05, .06, 300, .007, .0, 1.20, "Kollu", 8), ("Cowpea", "Pulses", "Grains", 85, .05, .06, 300, .007, .0, 1.20, "Karamani", 8),
    ("Kabuli Chickpea", "Pulses", "Grains", 95, .05, .05, 300, .006, .0, 1.15, "Whole", 10), ("Green Gram Whole", "Pulses", "Grains", 105, .06, .05, 300, .006, .0, 1.15, "Whole", 12),
]
# EXTENDED items are tracked and analysed individually; basket weight 0 keeps the headline basket index of the original 12 items unchanged.
COMMODITIES += [(e[0], e[1], e[2], "kg", True, True, 0) for e in EXTENDED]

CAT_ORDER = ["Vegetables", "Fruits", "Cereals", "Pulses", "Dairy & Eggs", "Oils & Spices"]
GROUPS = ["Grains", "Produce", "Dairy", "Oils"]

ALIASES = {
    "tomato": "Tomato", "tomatoes": "Tomato", "tamatar": "Tomato", "thakkali": "Tomato",
    "onion": "Onion", "onions": "Onion", "onion big": "Onion", "vengayam": "Onion",
    "potato": "Potato", "potatoes": "Potato", "aloo": "Potato",
    "banana": "Banana", "bananas": "Banana", "banana - green": "Banana", "plantain": "Banana",
    "apple": "Apple", "apples": "Apple",
    "rice": "Rice", "rice (raw)": "Rice",
    "wheat": "Wheat", "wheat (atta)": "Wheat",
    "tur dal": "Tur Dal", "arhar (tur/red gram)(whole)": "Tur Dal", "arhar dal(tur dal)": "Tur Dal", "tur/arhar dal": "Tur Dal", "arhar dal": "Tur Dal", "toor dal": "Tur Dal", "tur (arhar) dal": "Tur Dal",
    "milk": "Milk", "milk (toned)": "Milk",
    "egg": "Egg", "eggs": "Egg", "hen egg": "Egg",
    "brinjal": "Brinjal", "eggplant": "Brinjal", "brinjal ": "Brinjal", "kathirikai": "Brinjal", "lady's finger": "Ladies Finger", "ladies finger": "Ladies Finger", "bhindi(ladies finger)": "Ladies Finger",
    "okra": "Ladies Finger", "bendakaya": "Ladies Finger", "drumstick": "Drumstick", "murungai": "Drumstick", "cabbage": "Cabbage", "cauliflower": "Cauliflower", "carrot": "Carrot", "beans": "Beans",
    "french beans": "Beans", "beetroot": "Beetroot", "bitter gourd": "Bitter Gourd", "pavakkai": "Bitter Gourd", "bottle gourd": "Bottle Gourd", "snake gourd": "Snake Gourd", "ridge gourd": "Ridge Gourd",
    "pumpkin": "Pumpkin", "ash gourd": "Ash Gourd", "cucumber": "Cucumber", "capsicum": "Capsicum", "green chilli": "Green Chilli", "green chilly": "Green Chilli", "raw banana": "Raw Banana",
    "banana - raw": "Raw Banana", "cluster beans": "Cluster Beans", "radish": "Radish", "sweet potato": "Sweet Potato", "elephant yam (suran)": "Elephant Yam", "elephant yam": "Elephant Yam",
    "tapioca": "Tapioca", "ginger(green)": "Ginger", "ginger": "Ginger", "garlic": "Garlic", "coriander leaves": "Coriander Leaves", "spinach": "Spinach", "lemon": "Lemon", "green peas": "Green Peas",
    "mango (raw-ripe)": "Raw Mango", "raw mango": "Raw Mango", "small onion": "Small Onion", "shallots": "Small Onion", "sambar onion": "Small Onion", "mango": "Mango", "orange": "Orange",
    "mousambi(sweet lime)": "Sweet Lime", "sweet lime": "Sweet Lime", "grapes": "Grapes", "pomegranate": "Pomegranate", "papaya": "Papaya", "guava": "Guava", "water melon": "Watermelon",
    "watermelon": "Watermelon", "pineapple": "Pineapple", "sapota": "Sapota", "chikoo": "Sapota", "jack fruit": "Jackfruit", "jackfruit": "Jackfruit", "musk melon": "Muskmelon", "muskmelon": "Muskmelon",
    "ponni rice": "Ponni Rice", "idli rice": "Idli Rice", "ragi (finger millet)": "Ragi", "ragi": "Ragi", "bajra(pearl millet/cumbu)": "Bajra", "bajra": "Bajra", "jowar(sorghum)": "Jowar", "jowar": "Jowar",
    "maize": "Maize", "foxtail millet": "Foxtail Millet", "thinai": "Foxtail Millet", "little millet": "Little Millet", "samai": "Little Millet", "kodo millet": "Kodo Millet", "varagu": "Kodo Millet",
    "moong dal": "Moong Dal", "green gram dal": "Moong Dal", "urad dal": "Urad Dal", "black gram dal": "Urad Dal", "chana dal": "Chana Dal", "bengal gram dal": "Chana Dal", "masoor dal": "Masoor Dal",
    "lentil dal": "Masoor Dal", "horse gram": "Horse Gram", "kollu": "Horse Gram", "cowpea": "Cowpea", "cowpea (lobia/karamani)": "Cowpea", "kabuli chickpea": "Kabuli Chickpea",
    "kabuli chana(chickpeas-white)": "Kabuli Chickpea", "green gram (moong)(whole)": "Green Gram Whole", "green gram whole": "Green Gram Whole",
    "groundnut oil": "Groundnut Oil", "ground nut oil": "Groundnut Oil", "peanut oil": "Groundnut Oil",
    "sunflower oil": "Sunflower Oil", "sunflower oil (refined)": "Sunflower Oil",
}

# name, district, lat, lon, reports wholesale (mandi), reports retail (centre)
MARKETS = [
    ("Koyambedu (Chennai)", "Chennai",       13.0694, 80.1948, True,  True),
    ("Vellore",             "Vellore",       12.9165, 79.1325, True,  True),
    ("Madurai",             "Madurai",        9.9252, 78.1198, True,  True),
    ("Coimbatore",          "Coimbatore",    11.0168, 76.9558, True,  True),
    ("Salem",               "Salem",         11.6643, 78.1460, True,  True),
    ("Tiruchirappalli",     "Tiruchirappalli",10.7905, 78.7047, True,  True),
    ("Tirunelveli",         "Tirunelveli",    8.7139, 77.7567, True,  False),
    ("Erode",               "Erode",         11.3410, 77.7172, True,  True),
    ("Thanjavur",           "Thanjavur",     10.7870, 79.1378, True,  False),
    ("Dindigul",            "Dindigul",      10.3673, 77.9803, True,  False),
    ("Tiruppur",            "Tiruppur",      11.1085, 77.3411, True,  True),
    ("Cuddalore",           "Cuddalore",     11.7480, 79.7714, True,  True),
]
MARKET_ALIASES = {
    "koyambedu": "Koyambedu (Chennai)", "koyambedu(chennai)": "Koyambedu (Chennai)", "chennai": "Koyambedu (Chennai)",
    "koyambedu (chennai)": "Koyambedu (Chennai)", "chennai (koyambedu)": "Koyambedu (Chennai)",
    "trichy": "Tiruchirappalli", "tiruchirapalli": "Tiruchirappalli", "tiruchchirappalli": "Tiruchirappalli",
    "tirunelveli ": "Tirunelveli", "tirupur": "Tiruppur", "coimbatore(ukkadam)": "Coimbatore",
}
