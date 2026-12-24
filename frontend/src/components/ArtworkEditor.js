import { useEffect, useRef, useState } from "react";
import { Box, Button, Checkbox, Flex, FormControl, FormHelperText, FormLabel, Heading, HStack, Input, Radio, RadioGroup, SimpleGrid, Stack, Switch, Text, useRadio, useRadioGroup } from "@chakra-ui/react";
import { api } from "../lib/api";
import { TIERS, clock, errorMessage } from "../lib/chain";
import { openImage, preparePoster } from "../lib/poster";
import { PreviewArt } from "./Art";
import { Card, Notice } from "./ui";

// The server draws these themes. The colours here only label the choices.
const THEMES = [
  ["stage", "Stage lights", "linear-gradient(135deg,#1c0b45,#8b5cff 50%,#ff3d9a)"],
  ["aurora", "Aurora", "linear-gradient(135deg,#04122b,#12807d 55%,#3dffc8)"],
  ["sunrise", "Sunrise", "linear-gradient(135deg,#6a1b6e,#e2446b 45%,#ffd36b)"],
  ["mosaic", "Mosaic", "linear-gradient(135deg,#12305e,#0fb5a6 50%,#f5b83d)"],
  ["pulse", "Pulse", "linear-gradient(135deg,#0b1040,#6a35ff 45%,#ff4fa0 75%,#ffef5e)"],
  ["velvet", "Velvet", "linear-gradient(135deg,#4a0618,#c01f45 55%,#f2c55c)"],
  ["mehfil", "Mehfil", "linear-gradient(135deg,#3b0d1f,#ff8a3d 55%,#f6c560)"],
  ["nexus", "Nexus", "linear-gradient(135deg,#050b26,#5a3fd6 50%,#22e0ff)"],
  ["stadium", "Stadium", "linear-gradient(135deg,#041c2c,#19a974 55%,#ffd23f)"],
  ["comedy", "Comedy", "linear-gradient(135deg,#4a1a14,#c05544 50%,#ffd98a)"],
  ["bazaar", "Food street", "linear-gradient(135deg,#2b1055,#b5367a 50%,#ff9a56)"],
  ["campus", "Campus", "linear-gradient(135deg,#1b2a6b,#7a4fb5 50%,#ffd3a5)"],
];

const LOOKS = [["photo", "Original"], ["duotone", "Two-tone"], ["pop", "Pop art"]];

function ThemeOption({ label, colors, ...radio }) {
  const { getInputProps, getRadioProps } = useRadio(radio);
  return (
    <Box as="label" cursor="pointer">
      <input {...getInputProps()} />
      <Box {...getRadioProps()} borderRadius="12px" border="3px solid" borderColor="transparent" p="3px" _checked={{ borderColor: "brand.500" }} _focusVisible={{ boxShadow: "outline" }}>
        <Box h="52px" borderRadius="8px" bg={colors} />
        <Text fontSize="xs" fontWeight={700} textAlign="center" mt={1.5}>{label}</Text>
      </Box>
    </Box>
  );
}

const PREVIEW_DELAY = 900;

/** Theme and artist image, with live previews of every ticket type. details: what is printed on the ticket. */
export default function ArtworkEditor({ details, theme, poster, look, cutout, allowed, error, onChange }) {
  const [designs, setDesigns] = useState(null);
  const [drawing, setDrawing] = useState(false);
  const [working, setWorking] = useState(null);
  const [problem, setProblem] = useState(null);
  const [note, setNote] = useState(null);
  const [link, setLink] = useState("");
  const image = useRef(null);
  const latest = useRef(0);
  const input = useRef();
  const { getRootProps, getRadioProps } = useRadioGroup({ name: "theme", value: theme, onChange: (next) => onChange({ theme: next }) });

  const wanted = JSON.stringify({ ...details, startsAt: details.startsAt || clock(), theme, poster, look, cutout });
  // Without a start time the clock changes every second, which must not cause a new drawing
  const key = JSON.stringify({ ...details, theme, poster, look, cutout });
  useEffect(() => {
    const request = ++latest.current;
    const timer = setTimeout(async () => {
      setDrawing(true);
      try {
        const result = await api.post("/organizer/preview", JSON.parse(wanted));
        if (request !== latest.current) return;
        setDesigns(result.designs);
        setProblem(null);
      } catch (e) {
        if (request === latest.current) setProblem(`The preview could not be drawn. ${errorMessage(e)}`);
      }
      if (request === latest.current) setDrawing(false);
    }, PREVIEW_DELAY);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Prepares the image in this browser and saves the result. With the cut-out, only the artist is uploaded.
  const save = async (cut) => {
    setWorking(cut ? "Cutting out the artist" : "Saving the image");
    const saved = await api.post("/organizer/posters", { image: await preparePoster(image.current, cut) });
    onChange({ poster: saved.poster, cutout: cut });
  };
  const run = async (task) => {
    setProblem(null);
    setNote(null);
    try {
      await task();
    } catch (e) {
      setProblem(errorMessage(e));
    }
    setWorking(null);
  };
  const use = async (blob) => {
    image.current = await openImage(blob);
    onChange({ allowed: false });
    try {
      await save(true);
    } catch (e) {
      // Posters without a clear person still work as a full picture
      setNote(`${errorMessage(e)} The whole image is used instead.`);
      await save(false);
    }
  };
  const chooseFile = (e) => {
    const [file] = e.target.files;
    e.target.value = "";
    if (file) run(() => { setWorking("Opening the image"); return use(file); });
  };
  const chooseLink = () => run(async () => {
    setWorking("Downloading the image");
    const { type, image: data } = await api.post("/organizer/fetch-image", { url: link });
    await use(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type }));
    setLink("");
  });
  const remove = () => { image.current = null; setNote(null); onChange({ poster: null, cutout: false, look: "photo", allowed: false }); };

  return (
    <Card>
      <Heading as="h2" size="md">Ticket artwork</Heading>
      <Text color="navy.500" mt={1} mb={5}>Add the artist's photo and ChainPass turns it into NFT artwork, free of charge. Every ticket then gets its own serial number, colours and seal.</Text>
      <FormControl>
        <FormLabel htmlFor="poster">Artist photo or poster</FormLabel>
        <Stack direction={{ base: "column", md: "row" }} align={{ md: "center" }}>
          <Input id="poster" type="file" ref={input} accept="image/*" onChange={chooseFile} position="absolute" opacity={0} w="1px" h="1px" p={0} tabIndex={-1} />
          <Button onClick={() => input.current.click()} isLoading={Boolean(working)} loadingText={working} flexShrink={0}>{poster ? "Change image" : "Upload image"}</Button>
          <Text color="navy.500" fontSize="sm" textAlign="center">or</Text>
          <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https:// link to an image" aria-label="Link to an image" inputMode="url" autoComplete="off" isDisabled={Boolean(working)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (link.trim()) chooseLink(); } }} />
          <Button variant="outline" onClick={chooseLink} isDisabled={!link.trim() || Boolean(working)} flexShrink={0}>Use link</Button>
        </Stack>
        <FormHelperText>Optional. A clear photo from the waist up works best. The link must open an image, not a web page.</FormHelperText>
      </FormControl>
      {poster && (
        <Stack mt={5} spacing={4} bg="navy.50" borderRadius="12px" p={4}>
          <Flex as="label" align="center" gap={3}>
            <Switch isChecked={cutout} isDisabled={Boolean(working) || !image.current} onChange={(e) => { const cut = e.target.checked; run(() => save(cut)); }} />
            <Box>
              <Text fontWeight={700}>Cut out the artist with AI</Text>
              <Text fontSize="sm" color="navy.500">Free. It runs in this browser and puts the artist in front of the theme.</Text>
            </Box>
          </Flex>
          <RadioGroup value={look} onChange={(next) => onChange({ look: next })}>
            <Text fontSize="sm" fontWeight={700} mb={2}>Image style</Text>
            <HStack spacing={5} flexWrap="wrap">{LOOKS.map(([value, label]) => <Radio key={value} value={value} bg="surface">{label}</Radio>)}</HStack>
          </RadioGroup>
          <Box>
            <Checkbox isChecked={allowed} onChange={(e) => onChange({ allowed: e.target.checked })}>I own this image or have permission to use it</Checkbox>
            {error && <Text color="red.600" fontSize="sm" mt={1} role="alert">{error}</Text>}
          </Box>
          <Button variant="link" size="sm" alignSelf="flex-start" onClick={remove} isDisabled={Boolean(working)}>Remove image</Button>
        </Stack>
      )}
      {note && <Box mt={4}><Notice>{note}</Notice></Box>}
      <FormControl as="fieldset" mt={6}>
        <FormLabel as="legend">Theme</FormLabel>
        <SimpleGrid {...getRootProps()} columns={{ base: 3, md: 6 }} spacing={2}>
          {THEMES.map(([value, label, colors]) => <ThemeOption key={value} label={label} colors={colors} {...getRadioProps({ value })} />)}
        </SimpleGrid>
        <FormHelperText>{poster && !cutout ? "With a full image, the theme sets the lettering and colours below it." : "The background, lettering and colours. It is fixed once the event is approved."}</FormHelperText>
      </FormControl>
      <Flex justify="space-between" align="baseline" mt={6} mb={3}>
        <Text fontSize="sm" fontWeight={700}>Preview</Text>
        <Text fontSize="xs" color="navy.500" aria-live="polite">{drawing ? "Updating" : ""}</Text>
      </Flex>
      {problem && <Box mb={3}><Notice status="error">{problem}</Notice></Box>}
      <SimpleGrid columns={{ base: 1, sm: 3 }} spacing={4} data-preview={drawing || !designs ? "busy" : "ready"}>
        {TIERS.map((tier, i) => <PreviewArt key={tier} tier={tier} image={designs?.[i].image} busy={drawing} />)}
      </SimpleGrid>
    </Card>
  );
}
