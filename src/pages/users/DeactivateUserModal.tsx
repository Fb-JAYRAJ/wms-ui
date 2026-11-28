import { useEffect, useState } from 'react';
import { Alert, Button, Group, Modal, Stack, Text } from '@mantine/core';
import { usersApi } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { UserRecord } from '../../api/types';

interface DeactivateUserModalProps {
  user: UserRecord | null;
  onClose: () => void;
  onSuccess: (username: string) => Promise<void> | void;
  onError?: (message: string) => void;
}

export function DeactivateUserModal({
  user,
  onClose,
  onSuccess,
  onError,
}: DeactivateUserModalProps) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setErrorMessage(null);
      setIsSubmitting(false);
    }
  }, [user]);

  function handleClose() {
    if (isSubmitting) {
      return;
    }
    onClose();
  }

  async function handleConfirm() {
    if (!user) {
      return;
    }
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      await usersApi.update(user.id, { is_active: false });
      await onSuccess(user.username);
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.detail
          : 'Unable to deactivate user. Please try again.';
      setErrorMessage(message);
      onError?.(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal.Root
      opened={Boolean(user)}
      onClose={handleClose}
      size="sm"
      centered
      xOffset="3vw"
      closeOnClickOutside={!isSubmitting}
      closeOnEscape={!isSubmitting}
    >
      <Modal.Overlay />
      <Modal.Content data-testid="deactivate-dialog">
        <Modal.Header>
          <Modal.Title fw={600}>Confirm deactivation</Modal.Title>
          <Modal.CloseButton
            disabled={isSubmitting}
            aria-label="Close deactivate user dialog"
          />
        </Modal.Header>
        <Modal.Body>
          <Stack gap="sm">
            {errorMessage ? (
              <Alert
                color="red"
                role="alert"
                aria-live="assertive"
                variant="light"
                data-testid="deactivate-error"
              >
                {errorMessage}
              </Alert>
            ) : null}

            <Text size="sm">
              Deactivate account for <strong>{user?.username}</strong>? They will no
              longer be able to sign in until reactivated.
            </Text>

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
                type="button"
                color="red"
                data-testid="deactivate-confirm"
                loading={isSubmitting}
                disabled={isSubmitting}
                onClick={handleConfirm}
              >
                Deactivate
              </Button>
            </Group>
          </Stack>
        </Modal.Body>
      </Modal.Content>
    </Modal.Root>
  );
}
