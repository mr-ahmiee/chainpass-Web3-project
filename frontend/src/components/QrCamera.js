import { useCallback, useEffect, useRef, useState } from "react";
import { Box, Button, HStack, Input, Text, VisuallyHidden } from "@chakra-ui/react";
import jsQR from "jsqr";
import { Notice } from "./ui";

const SCAN_EVERY_MS = 150;
const MAX_WIDTH = 800;

function readQr(source, width, height, canvas) {
  const scale = Math.min(1, MAX_WIDTH / width);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data, canvas.width, canvas.height)?.data || null;
}

const CAMERA_ERRORS = {
  NotAllowedError: "Camera access is blocked. Allow the camera for this site in your browser settings, then try again.",
  NotFoundError: "No camera was found on this device.",
  NotReadableError: "The camera is being used by another app. Close it, then try again.",
};

export default function QrCamera({ onScan, autoStart = false, label = "Scan ticket" }) {
  const video = useRef(null);
  const canvas = useRef(document.createElement("canvas"));
  const file = useRef(null);
  const [state, setState] = useState(autoStart ? "on" : "off");
  const [error, setError] = useState(null);

  // Camera runs while state is "on"; the cleanup always releases it
  useEffect(() => {
    if (state !== "on") return undefined;
    let stopped = false;
    let stream = null;
    let timer = null;
    const tick = () => {
      if (stopped) return;
      const { current } = video;
      const text = current?.readyState >= 2 && current.videoWidth ? readQr(current, current.videoWidth, current.videoHeight, canvas.current) : null;
      if (text) onScan(text);
      else timer = setTimeout(tick, SCAN_EVERY_MS);
    };
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("The camera needs a secure (https) page and a current browser.");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false });
        if (stopped) return stream.getTracks().forEach((track) => track.stop());
        video.current.srcObject = stream;
        await video.current.play();
        tick();
      } catch (e) {
        if (!stopped) {
          setError(CAMERA_ERRORS[e.name] || e.message);
          setState("off");
        }
      }
      return undefined;
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [state, onScan]);

  const readFile = useCallback(async (e) => {
    const [chosen] = e.target.files;
    e.target.value = "";
    if (!chosen) return;
    setError(null);
    try {
      const image = await createImageBitmap(chosen);
      const text = readQr(image, image.width, image.height, canvas.current);
      if (text) onScan(text);
      else setError("No QR code was found in that photo.");
    } catch (_) {
      setError("That file could not be read as a photo.");
    }
  }, [onScan]);

  return (
    <Box>
      {state === "on" ? (
        <Box position="relative" borderRadius="16px" overflow="hidden" bg="navy.900">
          <Box as="video" ref={video} playsInline muted w="100%" h={{ base: "60vh", md: "420px" }} objectFit="cover" aria-label="Camera view" />
          <Box position="absolute" inset={0} m="auto" w="min(64%, 260px)" h="fit-content" sx={{ aspectRatio: "1" }} border="4px solid white" borderRadius="20px" pointerEvents="none" />
          <Text position="absolute" bottom={4} w="100%" textAlign="center" color="white" fontWeight={700}>Point at the ticket QR code</Text>
        </Box>
      ) : (
        <Button w="100%" h="96px" fontSize="2xl" onClick={() => { setError(null); setState("on"); }}>{label}</Button>
      )}
      {error && <Box mt={4}><Notice status="warning">{error}</Notice></Box>}
      <HStack mt={4} justify="center">
        {state === "on" && <Button variant="ghost" onClick={() => setState("off")}>Stop camera</Button>}
        <Button variant="ghost" onClick={() => file.current.click()}>Use a photo instead</Button>
        <VisuallyHidden><Input ref={file} type="file" accept="image/*" onChange={readFile} aria-label="Photo of a QR code" tabIndex={-1} /></VisuallyHidden>
      </HStack>
    </Box>
  );
}
