import { useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
  Button,
  Group,
  Modal,
  NativeSelect,
  PasswordInput,
  Stack,
  TextInput,
} from '@mantine/core';
import { usersApi } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { AssignableUserRole } from '../../api/types';

interface CreateUserModalProps {
  opened: boolean;
  onClose: () => void;
  onSuccess: (username: string) => Promise<void> | void;
}

type CreateUserField = 'username' | 'password' | 'role';
type CreateUserFieldErrors = Partial<Record<CreateUserField, string>>;

const ROLE_OPTIONS: { value: AssignableUserRole; label: string }[] = [
  { value: 'technician', label: 'Technician' },
  { value: 'auditor', label: 'Auditor' },
];

export function CreateUserModal({
  opened,
  onClose,
  onSuccess,
}: CreateUserModalProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AssignableUserRole>('technician');
  const [fieldErrors, setFieldErrors] = useState<CreateUserFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (opened) {
      setUsername('');
      setPassword('');
      setRole('technician');
      setFieldErrors({});
      setFormError(null);
      setIsSubmitting(false);
    }
  }, [opened]);

  function handleClose() {
    if (isSubmitting) {
      return;
    }
    onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const trimmedUsername = username.trim();
    const validationErrors: CreateUserFieldErrors = {};
    if (!trimmedUsername) {
      validationErrors.username = 'Username is required.';
    }
    if (!password) {
      validationErrors.password = 'Password is required.';
    }
    if (role !== 'auditor' && role !== 'technician') {
      validationErrors.role = 'Role must be auditor or technician.';
    }

    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const created = await usersApi.create({
        username: trimmedUsername,
        password,
        role,
      });
      await onSuccess(created.username);
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.detail);
        setFieldErrors({
          username: error.field_errors.username?.[0],
          password: error.field_errors.password?.[0],
          role: error.field_errors.role?.[0],
        });
      } else {
        setFormError('Unable to create user. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal.Root
      opened={opened}
      onClose={handleClose}
      size="md"
      centered
      xOffset="3vw"
      closeOnClickOutside={!isSubmitting}
      closeOnEscape={!isSubmitting}
    >
      <Modal.Overlay />
      <Modal.Content data-testid="create-user-dialog">
        <Modal.Header>
          <Modal.Title fw={600}>Create user</Modal.Title>
          <Modal.CloseButton
            disabled={isSubmitting}
            aria-label="Close create user dialog"
          />
        </Modal.Header>
        <Modal.Body>
          <form onSubmit={handleSubmit} noValidate>
            <Stack gap="sm">
              {formError ? (
                <Alert
                  color="red"
                  role="alert"
                  aria-live="assertive"
                  variant="light"
                  data-testid="create-user-error"
                >
                  {formError}
                </Alert>
              ) : null}

              <TextInput
                label="Username"
                description="Up to 150 characters (letters, digits, @ . + - _)."
                name="username"
                required
                data-autofocus
                data-testid="create-user-username"
                value={username}
                onChange={(e) => {
                  setUsername(e.currentTarget.value);
                  setFieldErrors((prev) => ({ ...prev, username: undefined }));
                }}
                error={fieldErrors.username}
              />

              <PasswordInput
                label="Password"
                description="12–128 characters, no whitespace."
                name="password"
                required
                data-testid="create-user-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.currentTarget.value);
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }}
                error={fieldErrors.password}
              />

              <NativeSelect
                label="Role"
                name="role"
                required
                data-testid="create-user-role"
                data={ROLE_OPTIONS}
                value={role}
                onChange={(e) => {
                  setRole(e.currentTarget.value as AssignableUserRole);
                  setFieldErrors((prev) => ({ ...prev, role: undefined }));
                }}
                error={fieldErrors.role}
              />

              <Group justify="flex-end" mt="xs" gap="xs">
                <Button
                  type="button"
                  variant="default"
                  onClick={handleClose}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  data-testid="create-user-submit"
                  loading={isSubmitting}
                  disabled={isSubmitting}
                >
                  Create user
                </Button>
              </Group>
            </Stack>
          </form>
        </Modal.Body>
      </Modal.Content>
    </Modal.Root>
  );
}
