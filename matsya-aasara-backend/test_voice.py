import requests

url = "http://127.0.0.1:5000/api/voice/transcribe"

with open("test.wav", "rb") as f:
    response = requests.post(url, files={"audio": f})

print("Status:", response.status_code)
print("Response:", response.json()["transcript"])