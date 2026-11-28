import { useState, type FormEvent } from 'react';
import {
  Alert,
  Button,
  Center,
  Container,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useLocation, useNavigate } from 'react-router';
import { ApiError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';

interface LocationState {
  from?: {
    pathname: string;
    search?: string;
  };
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const trimmedUsername = username.trim();
    const validationErrors: Record<string, string[]> = {};
    if (!trimmedUsername) {
      validationErrors.username = ['Username is required.'];
    }
    if (!password) {
      validationErrors.password = ['Password is required.'];
    }
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      await login({ username: trimmedUsername, password });
      const state = location.state as LocationState | null;
      const target = state?.from?.pathname
        ? `${state.from.pathname}${state.from.search ?? ''}`
        : '/map';
      navigate(target, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.detail);
        setFieldErrors(error.field_errors);
      } else {
        setFormError('Unable to sign in. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Center mih="100vh" px="md">
      <Container size={420} w="100%" p={0}>
        <Paper withBorder shadow="sm" p="xl" radius="md">
          <Stack gap="md">
            <div>
              <Title order={2}>Warehouse Management</Title>
              <Text c="dimmed" size="sm">
                Sign in with your assigned warehouse account.
              </Text>
            </div>

            {formError ? (
              <Alert color="red" role="alert" variant="light">
                {formError}
              </Alert>
            ) : null}

            <form onSubmit={handleSubmit} noValidate>
              <Stack gap="sm">
                <TextInput
                  label="Username"
                  name="username"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(event) => setUsername(event.currentTarget.value)}
                  error={fieldErrors.username?.[0]}
                />
                <PasswordInput
                  label="Password"
                  name="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.currentTarget.value)}
                  error={fieldErrors.password?.[0]}
                />
                <Button type="submit" fullWidth mt="xs" loading={isSubmitting}>
                  Sign in
                </Button>
              </Stack>
            </form>
          </Stack>
        </Paper>
      </Container>
    </Center>
  );
}
