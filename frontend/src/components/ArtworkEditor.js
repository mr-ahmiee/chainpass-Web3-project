import { useEffect, useRef, useState } from "react";
import { Box, Button, Checkbox, Flex, FormControl, FormHelperText, FormLabel, Heading, HStack, Input, SimpleGrid, Text, useRadio, useRadioGroup } from "@chakra-ui/react";
import { api } from "../lib/api";
import { TIERS, clock, errorMessage } from "../lib/chain";
import { preparePoster } from "../lib/poster";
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
];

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

/** Theme or poster, with live previews of every ticket type. details: what is printed on the ticket. */
export default function ArtworkEditor({ details, theme, poster, allowed, error, onChange }) {
  const [designs, setDesigns] = useState(null);
  const [drawing, setDrawing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState(null);
  const latest = useRef(0);
  const input = useRef();
  const { getRootProps, getRadioProps } = useRadioGroup({ name: "theme", value: theme, onChange: (next) => onChange({ theme: next }) });

  const wanted = JSON.stringify({ ...details, startsAt: details.startsAt || clock(), theme, poster });
  // Without a start time the clock changes every second, which must not cause a new drawing
  const key = JSON.stringify({ ...details, theme, poster });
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

  const choose = async (e) => {
    const [file] = e.target.files;
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setProblem(null);
    try {
      const saved = await api.post("/organizer/posters", { image: await preparePoster(file) });
      onChange({ poster: saved.poster, allowed: false });
    } catch (err) {
      setProblem(errorMessage(err));
    }
    setUploading(false);
  };

  return (
    <Card>
      <Heading as="h2" size="md">Ticket artwork</Heading>
      <Text color="navy.500" mt={1} mb={5}>ChainPass draws the artwork for free. Pick a theme, or upload your own poster. It is fixed once the event is approved.</Text>
      <FormControl as="fieldset">
        <FormLabel as="legend">Theme</FormLabel>
        <SimpleGrid {...getRootProps()} columns={{ base: 3, md: 6 }} spacing={2}>
          {THEMES.map(([value, label, colors]) => <ThemeOption key={value} label={label} colors={colors} {...getRadioProps({ value })} />)}
        </SimpleGrid>
        {poster && <FormHelperText>With a poster, the theme sets the lettering and colours below it.</FormHelperText>}
      </FormControl>
      <FormControl mt={5}>
        <FormLabel htmlFor="poster">Poster image</FormLabel>
        <HStack flexWrap="wrap">
          <Input id="poster" ref={input} type="file" accept="image/*" onChange={choose} position="absolute" opacity={0} w="1px" h="1px" p={0} tabIndex={-1} />
          <Button variant="outline" size="sm" onClick={() => input.current.click()} isLoading={uploading} loadingText="Uploading">{poster ? "Change poster" : "Upload poster"}</Button>
          {poster && <Button variant="ghost" size="sm" onClick={() => onChange({ poster: null, allowed: false })}>Remove poster</Button>}
        </HStack>
        <FormHelperText>Optional. At least 600 by 400 pixels. Keep faces and titles in the upper half, because ticket text covers the lower part.</FormHelperText>
      </FormControl>
      {poster && (
        <Box mt={4}>
          <Checkbox isChecked={allowed} onChange={(e) => onChange({ allowed: e.target.checked })}>I own this image or have permission to use it</Checkbox>
          {error && <Text color="red.600" fontSize="sm" mt={1} role="alert">{error}</Text>}
        </Box>
      )}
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
