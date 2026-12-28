
import pyaudio
import wave

audio = pyaudio.PyAudio()

stream = audio.open(
    format=pyaudio.paInt16,
    channels=1,
    rate=16000,
    input=True,
    frames_per_buffer=1024
)

print("Listening... Speak something for 5 seconds.")

frames = []

for i in range(0, int(16000 / 1024 * 5)):
    data = stream.read(1024, exception_on_overflow=False)
    frames.append(data)

print("Recording completed.")

stream.stop_stream()
stream.close()
audio.terminate()

with wave.open("mic_test.wav", "wb") as file:
    file.setnchannels(1)
    file.setsampwidth(2)
    file.setframerate(16000)
    file.writeframes(b"".join(frames))

print("Audio saved as mic_test.wav")
