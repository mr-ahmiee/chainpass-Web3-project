import { useState } from "react";
import { Box, Button, Heading, Input, Stack, Text } from "@chakra-ui/react";
import { api } from "../lib/api";
import { errorMessage } from "../lib/chain";
import { Card, Field, Notice } from "./ui";

export default function OrganizerSignIn({ onDone }) {
  const [creating, setCreating] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post(creating ? "/organizer/register" : "/organizer/login", { username: username.trim(), password });
      await onDone();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Card as="form" onSubmit={submit} maxW="440px" mx="auto">
      <Stack spacing={5}>
        <Box>
          <Heading as="h2" size="md">{creating ? "Create an organizer account" : "Sign in"}</Heading>
          <Text color="navy.500" mt={1}>You don't need a crypto wallet to manage events here.</Text>
        </Box>
        <Field label="Username" isRequired><Input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" /></Field>
        <Field label="Password" isRequired help={creating && "At least 10 characters. There is no password reset yet, so keep it safe."}>
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={creating ? "new-password" : "current-password"} />
        </Field>
        {error && <Notice status="error">{error}</Notice>}
        <Button type="submit" isLoading={busy}>{creating ? "Create account" : "Sign in"}</Button>
        <Button variant="ghost" onClick={() => { setCreating(!creating); setError(null); }}>{creating ? "I already have an account" : "Create an account"}</Button>
      </Stack>
    </Card>
  );
}
