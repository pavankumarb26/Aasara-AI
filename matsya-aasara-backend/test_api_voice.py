import requests
import base64

url = "http://127.0.0.1:5000/api/voice/chat"

with open("test.wav", "rb") as f:
    response = requests.post(
        url,
        files={"audio": ("test.wav", f, "audio/wav")},
        data={"conversation_id": "7"}
    )

data = response.json()

if response.status_code == 200 and data.get("audio"):
    audio = base64.b64decode(data["audio"])

    with open("api_response.wav", "wb") as f:
        f.write(audio)

    print("Audio saved successfully!")
    print("File: api_response.wav")
else:
    print("Error:", data)