import { Box, Flex, Text, keyframes } from "@chakra-ui/react";

const NAMES = ["Cheezious", "Domino's", "Foodpanda", "Careem", "Pepsi", "Jazz", "Daraz", "Savour Foods"];
const slide = keyframes`from { transform: translateX(0); } to { transform: translateX(-50%); }`;

/** A moving row of brand names. They are examples, which the line below says. */
export default function Sponsors() {
  return (
    <Box as="section" aria-label="Sample sponsors" bg="surface" borderY="1px solid" borderColor="navy.100" py={8} overflow="hidden">
      <Text textAlign="center" fontSize="sm" fontWeight={700} color="navy.500" mb={5}>Event sponsors</Text>
      <Box position="relative" sx={{ maskImage: "linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent)" }}>
        <Flex w="max-content" animation={`${slide} 34s linear infinite`} _hover={{ animationPlayState: "paused" }}>
          {/* Twice, so the row can loop without a gap */}
          {[0, 1].map((copy) => (
            <Flex key={copy} aria-hidden={copy === 1}>
              {NAMES.map((name) => <Text key={name} px={{ base: 6, md: 10 }} fontSize={{ base: "xl", md: "3xl" }} fontWeight={800} letterSpacing="-0.03em" color="navy.300" whiteSpace="nowrap" transition="color .2s" _hover={{ color: "navy.700" }}>{name}</Text>)}
            </Flex>
          ))}
        </Flex>
      </Box>
      <Text textAlign="center" fontSize="xs" color="navy.500" mt={5} px={4}>Sample names for this student project. These brands are not connected to ChainPass.</Text>
    </Box>
  );
}
