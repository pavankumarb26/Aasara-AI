/**
 * Pure Web Audio API microphone recorder that outputs a 16kHz mono PCM16 WAV blob.
 * Uses AudioWorkletNode to avoid the deprecated ScriptProcessorNode warning, with
 * an automatic fallback only for browsers without AudioWorklet support.
 */

export interface WavRecorderHandle {
  stop: () => Promise<Blob>;
  cancel: () => void;
  getAnalyser: () => AnalyserNode | null;
}

const WORKLET_PROCESSOR_CODE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      const channelCopy = new Float32Array(input[0]);
      this.port.postMessage(channelCopy, [channelCopy.buffer]);
    }
    return true;
  }
}
registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
`;

function encodeWav(samples: Float32Array, sourceSampleRate: number, targetSampleRate = 16000): Blob {
  const ratio = sourceSampleRate / targetSampleRate;
  const newLength = Math.max(1, Math.round(samples.length / ratio));
  const pcmData = new Int16Array(newLength);

  for (let i = 0; i < newLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += samples[j];
      count++;
    }
    const sample = count > 0 ? sum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    pcmData[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  const buffer = new ArrayBuffer(44 + pcmData.length * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + pcmData.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, targetSampleRate, true);
  view.setUint32(28, targetSampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeString(36, 'data');
  view.setUint32(40, pcmData.length * 2, true);

  let offset = 44;
  for (let i = 0; i < pcmData.length; i++, offset += 2) {
    view.setInt16(offset, pcmData[i], true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export async function startWavRecording(): Promise<WavRecorderHandle> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('Microphone recording is not supported in this browser.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      channelCount: 1,
    },
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioContext = new AudioCtx();
  if (audioContext.state === 'suspended') {
    await audioContext.resume();
  }

  const source = audioContext.createMediaStreamSource(stream);
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 256;

  const chunks: Float32Array[] = [];
  let closed = false;
  let captureNode: AudioNode;
  let workletUrl: string | null = null;
  // Mute node prevents mic feedback while keeping the AudioWorklet graph active.
  const muteGain = audioContext.createGain();
  muteGain.gain.value = 0;

  if (typeof AudioWorkletNode !== 'undefined' && audioContext.audioWorklet) {
    const blob = new Blob([WORKLET_PROCESSOR_CODE], { type: 'application/javascript' });
    workletUrl = URL.createObjectURL(blob);
    await audioContext.audioWorklet.addModule(workletUrl);
    const workletNode = new AudioWorkletNode(audioContext, 'pcm-capture-processor');
    workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
      if (!closed && event.data && event.data.length > 0) {
        chunks.push(event.data);
      }
    };
    captureNode = workletNode;
  } else {
    const processor = audioContext.createScriptProcessor(4096, 1, 1);
    processor.onaudioprocess = (event) => {
      if (closed) return;
      const channelData = event.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(channelData));
    };
    captureNode = processor;
  }

  source.connect(analyser);
  analyser.connect(captureNode);
  captureNode.connect(muteGain);
  muteGain.connect(audioContext.destination);

  const cleanup = () => {
    if (closed) return;
    closed = true;
    try {
      captureNode.disconnect();
      muteGain.disconnect();
      analyser.disconnect();
      source.disconnect();
    } catch {
      // Ignore disconnect errors during teardown
    }
    if (workletUrl) {
      URL.revokeObjectURL(workletUrl);
      workletUrl = null;
    }
    stream.getTracks().forEach((track) => track.stop());
    void audioContext.close().catch(() => {});
  };

  return {
    getAnalyser: () => (closed ? null : analyser),
    cancel: () => {
      cleanup();
    },
    stop: async () => {
      const sampleRate = audioContext.sampleRate;
      cleanup();

      const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
      const merged = new Float32Array(totalLength);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.length;
      }

      return encodeWav(merged, sampleRate, 16000);
    },
  };
}

export function base64AudioToUrl(base64: string, format = 'wav'): string {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const binary = window.atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const mime = format === 'mp3' ? 'audio/mpeg' : `audio/${format}`;
  const blob = new Blob([bytes], { type: mime });
  return URL.createObjectURL(blob);
}
