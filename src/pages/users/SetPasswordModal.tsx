import { useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
  Button,
  Group,
  Modal,
  PasswordInput,
  Stack,
} from '@mantine/core';
import { usersApi } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { UserRecord } from '../../api/types';

interface SetPasswordModalProps {
  user: UserRecord | null;
  onClose: () => void;
  onSuccess: (username: string) => Promise<void> | void;
}

export function SetPasswordModal({
  user,
  onClose,
  onSuccess,
}: SetPasswordModalProps) {
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setPassword('');
      setFieldError(undefined);
      setFormError(null);
      setIsSubmitting(false);
    }
  }, [user]);

  function handleClose() {
    if (isSubmitting) {
      return;
    }
    onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      return;
    }
    setFormError(null);

    if (!password) {
      setFieldError('Password is required.');
      return;
    }

    setFieldError(undefined);
    setIsSubmitting(true);

    try {
      await usersApi.setPassword(user.id, { password });
      await onSuccess(user.username);
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.detail);
        setFieldError(error.field_errors.password?.[0]);
      } else {
        setFormError('Unable to update password. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal.Root
      opened={Boolean(user)}
      onClose={handleClose}
      size="md"
      centered
      xOffset="3vw"
      closeOnClickOutside={!isSubmitting}
      closeOnEscape={!isSubmitting}
    >
      <Modal.Overlay />
      <Modal.Content data-testid="set-password-dialog">
        <Modal.Header>
          <Modal.Title fw={600}>
            {user ? `Set password for ${user.username}` : 'Set password'}
          </Modal.Title>
          <Modal.CloseButton
            disabled={isSubmitting}
            aria-label="Close set password dialog"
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
                  data-testid="set-password-error"
                >
                  {formError}
                </Alert>
              ) : null}

              <PasswordInput
                label="New password"
                description="12–128 characters, no whitespace."
                name="password"
                required
                data-autofocus
                data-testid="set-password-input"
                value={password}
                onChange={(e) => {
                  setPassword(e.currentTarget.value);
                  setFieldError(undefined);
                }}
                error={fieldError}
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
                  data-testid="set-password-submit"
                  loading={isSubmitting}
                  disabled={isSubmitting}
                >
                  Save password
                </Button>
              </Group>
            </Stack>
          </form>
        </Modal.Body>
      </Modal.Content>
    </Modal.Root>
  );
}
