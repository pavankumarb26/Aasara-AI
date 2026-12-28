
import requests

base = "http://127.0.0.1:5000"

# 1. Create user
r = requests.post(
    base + "/api/users",
    json={
        "name": "Test User",
        "phone": "9000000001",
        "village": "Visakhapatnam",
        "district": "Visakhapatnam",
        "preferred_language": "Telugu",
        "consent_to_memory": True
    }
)

print("\nCREATE USER:", r.status_code, r.json())

if r.status_code != 201:
    exit()

user_id = r.json()["user"]["id"]

# 2. Retrieve user
r = requests.get(f"{base}/api/users/{user_id}")
print("\nUSER PROFILE:", r.status_code, r.json())

# 3. Create a case linked to the user
r = requests.post(
    base + "/api/cases",
    json={
        "user_id": user_id,
        "fisherman_name": "Ramesh",
        "incident_type": "missing_fisherman",
        "description": "Fisherman has not returned.",
        "incident_date": "2026-12-27",
        "location": "Visakhapatnam coast"
    }
)

print("\nCREATE CASE:", r.status_code, r.json())

if r.status_code != 201:
    exit()

reference = r.json()["case"]["case_reference"]

# 4. Retrieve this user's cases
r = requests.get(f"{base}/api/users/{user_id}/cases")
print("\nUSER CASES:", r.status_code, r.json())

# 5. Upload a document
with open("test_document.pdf", "wb") as f:
    f.write(b"%PDF-1.4\nPrototype test document\n%%EOF")

with open("test_document.pdf", "rb") as f:
    r = requests.post(
        f"{base}/api/cases/{reference}/documents",
        files={"file": ("test_document.pdf", f, "application/pdf")}
    )

print("\nDOCUMENT UPLOAD:", r.status_code, r.json())

# 6. Retrieve case details
r = requests.get(f"{base}/api/cases/{reference}")
print("\nFINAL CASE DETAILS:", r.status_code, r.json())
