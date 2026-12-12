import { useEffect, useId, useRef, useState } from "react";



export default function SerialNumberScanner({ onDetected }) {
  const [cameraActive, setCameraActive] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [error, setError] = useState("");
  const onDetectedRef = useRef(onDetected);
  const scannerId = `serial-scanner-${useId().replace(/:/g, "")}`;

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    if (!cameraActive) return;

    let scanner = null;
    let cancelled = false;
    let scanHandled = false;

    async function startCamera() {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        scanner = new Html5Qrcode(scannerId);

        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 10,
            qrbox: { width: 250, height: 150 },
            aspectRatio: 1.333,
          },
          (decodedText) => {
            if (scanHandled || cancelled) return;
            scanHandled = true;

            const value = String(decodedText || "").trim();
            if (value) onDetectedRef.current(value);

            setCameraActive(false);
          },
          () => {}
        );

        if (cancelled && scanner.isScanning) {
          await scanner.stop();
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err?.message ||
            "Unable to start camera. Check camera permission and HTTPS."
          );
          setCameraActive(false);
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;

      if (scanner) {
        (async () => {
          try {
            if (scanner.isScanning) await scanner.stop();
          } catch {}

          try {
            await scanner.clear();
          } catch {}
        })();
      }
    };
  }, [cameraActive, scannerId]);

  async function handlePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    setError("");
    setProcessingPhoto(true);

    let worker = null;

    try {
      const { createWorker } = await import("tesseract.js");
      worker = await createWorker("eng");
      const result = await worker.recognize(file);
      const recognizedText = String(result?.data?.text || "").trim();

      if (!recognizedText) {
        setError("No readable text found. Try a clearer, closer photo.");
      } else {
        onDetectedRef.current(recognizedText);
      }
    } catch (err) {
      setError(err?.message || "Unable to read this photo.");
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
          disabled={processingPhoto}
          title={cameraActive ? "Close Camera" : "Live Camera Scan"}
          aria-label={cameraActive ? "Close Camera" : "Live Camera Scan"}
          className="flex h-11 w-11 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {cameraActive ? (
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7h4l2-3h6l2 3h4v13H3z" />
              <path d="m4 4 16 16" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7h4l2-3h6l2 3h4v13H3z" />
              <circle cx="12" cy="13" r="3" />
            </svg>
          )}
        </button>

        <label
          title="Scan from Gallery"
          aria-label="Scan from Gallery"
          className={`flex h-11 w-11 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 ${processingPhoto || cameraActive ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-indigo-100"}`}
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="m21 15-5-5L5 21" />
          </svg>
          <input
            type="file"
            accept="image/*"
            disabled={processingPhoto || cameraActive}
            onChange={handlePhoto}
            className="sr-only"
          />
        </label>
      </div>


      {cameraActive && (
        <div className="overflow-hidden rounded-lg border border-blue-200 bg-black p-2">
          <div id={scannerId} className="w-full" />
          <p className="mt-2 text-center text-xs text-white">
            Point your rear camera at the barcode or QR code.
          </p>
        </div>
      )}

      {processingPhoto && (
        <p className="text-sm text-indigo-700">
          Reading serial numbers from your photo. Please wait...
        </p>
      )}

      {error && (
        <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <p className="text-xs text-gray-500">
        Review scanned serial numbers before adding. Check characters such as
        O/0 and I/1.
      </p>
    </div>
  );
}
