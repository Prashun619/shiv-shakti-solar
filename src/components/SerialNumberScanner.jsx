
import { useEffect, useRef, useState } from "react";

function makeVariants(source) {
  const width = source.videoWidth || source.width;
  const height = source.videoHeight || source.height;
  const scale = Math.max(2, Math.min(4, 2000 / width));

  const variants = [];

  for (const mode of ["gray", "threshold"]) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < image.data.length; i += 4) {
      const gray =
        0.299 * image.data[i] +
        0.587 * image.data[i + 1] +
        0.114 * image.data[i + 2];

      const enhanced = Math.max(
        0,
        Math.min(255, (gray - 128) * 1.8 + 128)
      );

      const value =
        mode === "threshold"
          ? enhanced > 155 ? 255 : 0
          : enhanced;

      image.data[i] = value;
      image.data[i + 1] = value;
      image.data[i + 2] = value;
    }

    ctx.putImageData(image, 0, 0);
    variants.push(canvas);
  }

  return variants;
}

function extractCandidates(text) {
  const lines = String(text || "")
    .toUpperCase()
    .split(/\r?\n/)
    .map((line) => line.replace(/[^A-Z0-9]/g, ""))
    .filter((line) => line.length >= 10 && line.length <= 20);

  return [...new Set(
    lines.filter((line) => /[A-Z]/.test(line) && /\d/.test(line))
  )];
}

function needsConfirmation(serial, readings) {
  // These characters are commonly confused by OCR.
  const suspicious = /[01S5B8]/.test(serial);

  // Different OCR passes disagreeing also requires review.
  const disagreement = new Set(readings).size > 1;

  return suspicious || disagreement;
}

async function recognizeSerials(worker, source) {
  const variants = makeVariants(source);
  const readings = [];

  for (let i = 0; i < variants.length; i++) {
    await worker.setParameters({
      tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
      tessedit_pageseg_mode: i === 0 ? "6" : "11",
    });

    const result = await worker.recognize(variants[i]);
    readings.push(...extractCandidates(result?.data?.text));
  }

  const counts = new Map();

  for (const reading of readings) {
    counts.set(reading, (counts.get(reading) || 0) + 1);
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([serial]) => serial);
}

export default function SerialNumberScanner({ onDetected }) {
  const [cameraActive, setCameraActive] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [error, setError] = useState("");
  const [pendingSerials, setPendingSerials] = useState([]);

  const videoRef = useRef(null);
  const onDetectedRef = useRef(onDetected);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  function acceptSerials() {
    const values = pendingSerials
      .filter((item) => item.selected)
      .map((item) => item.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ""))
      .filter((value) => value.length >= 10 && value.length <= 20);

    if (!values.length) {
      setError("Please enter at least one valid serial number.");
      return;
    }

    onDetectedRef.current([...new Set(values)].join("\n"));
    setPendingSerials([]);
    setError("");
  }

  useEffect(() => {
    if (!cameraActive) return;

    let cancelled = false;
    let stream = null;
    let worker = null;

    async function startCameraOCR() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera requires HTTPS and browser permission.");
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        if (cancelled) return;

        const video = videoRef.current;
        if (!video) return;

        video.srcObject = stream;
        await video.play();

        const { createWorker } = await import("tesseract.js");
        worker = await createWorker("eng");

        while (!cancelled) {
          if (video.readyState >= 2 && video.videoWidth > 0) {
            const candidates = await recognizeSerials(worker, video);

            if (candidates.length && !cancelled) {
              setPendingSerials(
                candidates.map((value) => ({
                  value,
                  selected: true,
                  review: needsConfirmation(value, candidates),
                }))
              );
              setCameraActive(false);
              break;
            }
          }

          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || "Unable to recognize printed serial number.");
          setCameraActive(false);
        }
      } finally {
        if (stream) stream.getTracks().forEach((track) => track.stop());

        if (worker) {
          try {
            await worker.terminate();
          } catch {}
        }
      }
    }

    startCameraOCR();

    return () => {
      cancelled = true;
      if (stream) stream.getTracks().forEach((track) => track.stop());

      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [cameraActive]);

  async function handlePhoto(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";

    if (!files.length) return;

    setError("");
    setProcessingPhoto(true);
    setPendingSerials([]);

    let worker = null;

    try {
      const { createWorker } = await import("tesseract.js");
      worker = await createWorker("eng");

      const allSerials = [];
      const failedFiles = [];

      for (const file of files) {
        try {
          const bitmap = await createImageBitmap(file);
          const candidates = await recognizeSerials(worker, bitmap);
          bitmap.close();

          if (candidates.length) {
            allSerials.push(...candidates);
          } else {
            failedFiles.push(file.name);
          }
        } catch {
          failedFiles.push(file.name);
        }
      }

      const unique = [...new Set(allSerials)];

      if (unique.length) {
        setPendingSerials(
          unique.map((value) => ({
            value,
            selected: true,
            review: needsConfirmation(value, allSerials),
          }))
        );
      } else {
        setError("No serial number recognized. Try a closer, sharper photo.");
      }

      if (failedFiles.length) {
        setError(
          `${failedFiles.length} photo(s) could not be read. Review the recognized results.`
        );
      }
    } catch (err) {
      setError(err?.message || "Unable to process the selected photos.");
    } finally {
      if (worker) {
        try {
          await worker.terminate();
        } catch {}
      }

      setProcessingPhoto(false);
    }
  }

  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setError("");
            setCameraActive((active) => !active);
          }}
          disabled={processingPhoto || pendingSerials.length > 0}
          title={cameraActive ? "Close Camera" : "Live Serial OCR"}
          aria-label={cameraActive ? "Close Camera" : "Live Serial OCR"}
          className="flex h-11 w-11 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {cameraActive ? "✕" : "📷"}
        </button>

        <label
          title="Read Serial Number from Gallery"
          className={`flex h-11 w-11 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 ${
            processingPhoto || cameraActive || pendingSerials.length
              ? "pointer-events-none opacity-50"
              : "cursor-pointer hover:bg-indigo-100"
          }`}
        >
          <span className="text-xl">▧</span>
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={processingPhoto || cameraActive || pendingSerials.length > 0}
            onChange={handlePhoto}
            className="sr-only"
          />
        </label>
      </div>

      {cameraActive && (
        <div className="overflow-hidden rounded-lg border border-blue-200 bg-black p-2">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="w-full rounded-lg"
          />
          <p className="mt-2 text-center text-xs text-white">
            Point at the printed serial number and keep it in focus.
          </p>
        </div>
      )}

      {processingPhoto && (
        <p className="text-sm text-indigo-700">
          Comparing multiple OCR readings. Please wait...
        </p>
      )}

      {pendingSerials.length > 0 && (
        <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
          <div>
            <p className="font-semibold text-amber-900">
              Confirm detected serial numbers
            </p>
            <p className="text-xs text-amber-800">
              Check highlighted readings carefully. You can correct any character.
            </p>
          </div>

          {pendingSerials.map((item, index) => (
            <div key={index} className="space-y-1">
              <label className="text-xs font-medium text-gray-700">
                Serial number {index + 1}
                {item.review && (
                  <span className="ml-2 text-amber-700">
                    Please verify
                  </span>
                )}
              </label>
              <input
                type="checkbox"
                checked={item.selected !== false}
                onChange={(event) => {
                  const updated = [...pendingSerials];
                  updated[index] = {
                    ...updated[index],
                    selected: event.target.checked,
                  };
                  setPendingSerials(updated);
                }}
                className="h-5 w-5 cursor-pointer accent-green-600"
              />
              <input
                type="text"
                value={item.value}
                maxLength={20}
                onChange={(event) => {
                  const updated = [...pendingSerials];
                  updated[index] = {
                    ...updated[index],
                    value: event.target.value.toUpperCase(),
                  };
                  setPendingSerials(updated);
                }}
                className="w-full rounded-lg border border-gray-300 bg-white p-2 font-mono text-base tracking-wider"
              />
            </div>
          ))}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={acceptSerials}
              className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700"
            >
              Confirm and Add
            </button>

            <button
              type="button"
              onClick={() => setPendingSerials([])}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <p className="text-xs text-gray-500">
        Printed-text OCR only. Review uncertain characters such as Q/0 and I/1 before adding.
      </p>
    </div>
  );
}
