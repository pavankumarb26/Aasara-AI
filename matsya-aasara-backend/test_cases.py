
import requests

base = "http://127.0.0.1:5000/api/cases"

# 1. Create an incident
data = {
    "fisherman_name": "Ramesh",
    "incident_type": "missing_fisherman",
    "description": "Fisherman has not returned from fishing.",
    "incident_date": "2026-12-27",
    "location": "Visakhapatnam coast"
}

r = requests.post(base, json=data)
print("\nCREATE:", r.status_code, r.json())

if r.status_code != 201:
    exit()

reference = r.json()["case"]["case_reference"]
print("\nCASE REFERENCE:", reference)

# 2. List incidents
r = requests.get(base)
print("\nLIST:", r.status_code, r.json())

# 3. Get incident details
r = requests.get(f"{base}/{reference}")
print("\nDETAILS:", r.status_code, r.json())

# 4. Update status
r = requests.patch(
    f"{base}/{reference}/status",
    json={"status": "Under review"}
)
print("\nSTATUS UPDATE:", r.status_code, r.json())

# 5. Add follow-up
r = requests.post(
    f"{base}/{reference}/followups",
    json={"action": "Contact the family for further information"}
)
print("\nFOLLOW-UP:", r.status_code, r.json())
