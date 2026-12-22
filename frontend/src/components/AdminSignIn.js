import { useState } from "react";
import { Box, Button, Heading, Input, Stack, Text } from "@chakra-ui/react";
import { useSession } from "../context/useSession";
import { api } from "../lib/api";
import { errorMessage } from "../lib/chain";
import { Card, Field, Loading, Notice } from "./ui";

function SignIn({ onDone }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post("/admin/login", { email, password });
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
          <Heading as="h2" size="md">Admin sign-in</Heading>
          <Text color="navy.500" mt={1}>For the ChainPass administrator only. There is one account and no sign-up.</Text>
        </Box>
        <Field label="Email" isRequired><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></Field>
        <Field label="Password" isRequired><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>
        {error && <Notice status="error">{error}</Notice>}
        <Button type="submit" isLoading={busy}>Sign in</Button>
      </Stack>
    </Card>
  );
}

/** Shows children(session) once the administrator has signed in. The server checks this again on every request. */
export default function AdminOnly({ children }) {
  const session = useSession("/admin");
  if (session.status === "loading") return <Loading label="Loading" />;
  if (session.status === "error") return <Notice status="error">{session.error}</Notice>;
  return session.status === "ready" ? children(session) : <SignIn onDone={session.reload} />;
}
