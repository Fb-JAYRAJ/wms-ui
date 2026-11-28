import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Center,
  Group,
  Loader,
  NativeSelect,
  Notification,
  Stack,
  Table,
  Text,
  Title,
  Tooltip,
} from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usersApi } from '../api/client';
import { ApiError } from '../api/errors';
import type { AssignableUserRole, UserRecord } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useDocumentTitle } from '../utils/useDocumentTitle';
import { CreateUserModal } from './users/CreateUserModal';
import { DeactivateUserModal } from './users/DeactivateUserModal';
import { SetPasswordModal } from './users/SetPasswordModal';

const ASSIGNABLE_ROLE_OPTIONS = [
  { value: 'auditor', label: 'Auditor' },
  { value: 'technician', label: 'Technician' },
];

const ADMIN_VIEW_ROLE_OPTIONS = [
  { value: 'admin', label: 'Admin', disabled: true },
  ...ASSIGNABLE_ROLE_OPTIONS,
];

const SELF_GUARD_MESSAGE = 'You cannot change your own role or deactivate your own account.';

export function UsersPage() {
  useDocumentTitle('User Administration');
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const isMobile = useMediaQuery('(max-width: 47.99em)', false, {
    getInitialValueInEffect: false,
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [passwordTarget, setPasswordTarget] = useState<UserRecord | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<UserRecord | null>(null);
  const [busyUserId, setBusyUserId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  const {
    data: users,
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['users'],
    queryFn: ({ signal }) => usersApi.list({ signal }),
  });

  async function refreshUsers() {
    await queryClient.invalidateQueries({ queryKey: ['users'] });
  }

  async function handleRoleChange(target: UserRecord, nextRole: string) {
    if (currentUser?.id === target.id) {
      return;
    }
    if (nextRole !== 'auditor' && nextRole !== 'technician') {
      return;
    }
    setActionError(null);
    setBusyUserId(target.id);

    try {
      await usersApi.update(target.id, { role: nextRole as AssignableUserRole });
      await refreshUsers();
      setNotification(`Updated role for ${target.username} to ${nextRole}.`);
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.detail
          : 'Unable to update user role. Please try again.',
      );
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleReactivate(target: UserRecord) {
    if (currentUser?.id === target.id) {
      return;
    }
    setActionError(null);
    setBusyUserId(target.id);

    try {
      await usersApi.update(target.id, { is_active: true });
      await refreshUsers();
      setNotification(`Reactivated user ${target.username}.`);
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.detail
          : 'Unable to reactivate user. Please try again.',
      );
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleCreateSuccess(username: string) {
    setActionError(null);
    await refreshUsers();
    setCreateOpen(false);
    setNotification(`Created user ${username}.`);
  }

  async function handleSetPasswordSuccess(username: string) {
    setActionError(null);
    await refreshUsers();
    setPasswordTarget(null);
    setNotification(`Updated password for ${username}.`);
  }

  async function handleDeactivateSuccess(username: string) {
    setActionError(null);
    await refreshUsers();
    setDeactivateTarget(null);
    setNotification(`Deactivated user ${username}.`);
  }

  function renderRoleControl(record: UserRecord) {
    const isSelf = currentUser?.id === record.id;
    const isBusy = busyUserId === record.id;
    const options =
      record.role === 'admin' ? ADMIN_VIEW_ROLE_OPTIONS : ASSIGNABLE_ROLE_OPTIONS;

    const select = (
      <NativeSelect
        size="xs"
        aria-label={`Role for ${record.username}`}
        aria-describedby={isSelf ? `self-guard-${record.username}` : undefined}
        data-testid={`role-select-${record.username}`}
        data={options}
        value={record.role}
        disabled={isBusy || isSelf}
        onChange={(e) => void handleRoleChange(record, e.currentTarget.value)}
      />
    );

    if (!isSelf) {
      return select;
    }

    return (
      <Stack gap={4}>
        <Tooltip label={SELF_GUARD_MESSAGE}>
          <span>{select}</span>
        </Tooltip>
        <Text
          id={`self-guard-${record.username}`}
          size="xs"
          c="gray.7"
          data-testid={`self-guard-${record.username}`}
        >
          {SELF_GUARD_MESSAGE}
        </Text>
      </Stack>
    );
  }

  function renderActionButtons(record: UserRecord) {
    const isSelf = currentUser?.id === record.id;
    const isBusy = busyUserId === record.id;

    const toggleButton = record.is_active ? (
      <Button
        size="xs"
        color="red"
        variant="light"
        data-testid={`deactivate-${record.username}`}
        disabled={isBusy || isSelf}
        onClick={() => {
          setActionError(null);
          setDeactivateTarget(record);
        }}
      >
        Deactivate
      </Button>
    ) : (
      <Button
        size="xs"
        color="teal"
        variant="light"
        data-testid={`reactivate-${record.username}`}
        loading={isBusy}
        disabled={isBusy || isSelf}
        onClick={() => void handleReactivate(record)}
      >
        Reactivate
      </Button>
    );

    return (
      <Group gap="xs" wrap="wrap">
        <Button
          size="xs"
          variant="light"
          data-testid={`set-password-${record.username}`}
          disabled={isBusy}
          onClick={() => {
            setActionError(null);
            setPasswordTarget(record);
          }}
        >
          Set password
        </Button>
        {isSelf ? (
          <Tooltip label={SELF_GUARD_MESSAGE}>
            <span>{toggleButton}</span>
          </Tooltip>
        ) : (
          toggleButton
        )}
      </Group>
    );
  }

  const displayedError =
    actionError ??
    (isError
      ? error instanceof ApiError
        ? error.detail
        : 'Unable to load users.'
      : null);

  return (
    <Stack gap="md">
      <Group justify="space-between" align="center" wrap="wrap" gap="sm">
        <Title order={2}>User Administration</Title>
        <Button
          data-testid="create-user-button"
          onClick={() => {
            setActionError(null);
            setCreateOpen(true);
          }}
        >
          Create user
        </Button>
      </Group>

      {notification ? (
        <Notification
          color="teal"
          withBorder
          withCloseButton
          role="status"
          aria-live="polite"
          data-testid="users-notification"
          onClose={() => setNotification(null)}
        >
          {notification}
        </Notification>
      ) : null}

      {displayedError ? (
        <Alert
          color="red"
          variant="light"
          role="alert"
          aria-live="assertive"
          withCloseButton={Boolean(actionError && !isError)}
          onClose={() => setActionError(null)}
          data-testid="users-error"
        >
          <Group justify="space-between" align="center" gap="sm" wrap="wrap">
            <Text size="sm">{displayedError}</Text>
            {isError ? (
              <Button
                size="xs"
                variant="outline"
                color="red"
                onClick={() => void refetch()}
              >
                Retry
              </Button>
            ) : null}
          </Group>
        </Alert>
      ) : null}

      {isPending && !users ? (
        <Center py="xl">
          <Group gap="sm">
            <Loader size="sm" aria-label="Loading users" />
            <Text size="sm" c="gray.7">
              Loading users...
            </Text>
          </Group>
        </Center>
      ) : null}

      {!isPending && !isError && users && users.length === 0 ? (
        <Card withBorder padding="lg" radius="md">
          <Text size="sm" c="gray.7">
            No users found.
          </Text>
        </Card>
      ) : null}

      {users && users.length > 0 ? (
        isMobile ? (
          <Stack gap="sm" data-testid="users-list">
            {users.map((record) => (
              <Card
                key={record.id}
                withBorder
                padding="md"
                radius="md"
                data-testid={`user-row-${record.username}`}
              >
                <Stack gap="xs">
                  <Group justify="space-between" align="center" wrap="wrap" gap="xs">
                    <Group gap={6}>
                      <Text fw={600} size="sm">
                        {record.username}
                      </Text>
                      {currentUser?.id === record.id ? (
                        <Badge size="xs" variant="outline">
                          You
                        </Badge>
                      ) : null}
                    </Group>
                    <Badge
                      size="sm"
                      variant="light"
                      color={record.is_active ? 'green' : 'gray'}
                    >
                      {record.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </Group>

                  {renderRoleControl(record)}
                  {renderActionButtons(record)}
                </Stack>
              </Card>
            ))}
          </Stack>
        ) : (
          <Table.ScrollContainer minWidth={640}>
            <Table
              striped
              highlightOnHover
              withTableBorder
              data-testid="users-table"
            >
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Username</Table.Th>
                  <Table.Th>Role</Table.Th>
                  <Table.Th>Status</Table.Th>
                  <Table.Th>Actions</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {users.map((record) => (
                  <Table.Tr
                    key={record.id}
                    data-testid={`user-row-${record.username}`}
                  >
                    <Table.Td>
                      <Group gap={6} wrap="nowrap">
                        <Text size="sm" fw={500}>
                          {record.username}
                        </Text>
                        {currentUser?.id === record.id ? (
                          <Badge size="xs" variant="outline">
                            You
                          </Badge>
                        ) : null}
                      </Group>
                    </Table.Td>
                    <Table.Td>{renderRoleControl(record)}</Table.Td>
                    <Table.Td>
                      <Badge
                        size="sm"
                        variant="light"
                        color={record.is_active ? 'green' : 'gray'}
                      >
                        {record.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </Table.Td>
                    <Table.Td>{renderActionButtons(record)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )
      ) : null}

      <CreateUserModal
        opened={createOpen}
        onClose={() => setCreateOpen(false)}
        onSuccess={handleCreateSuccess}
      />

      <SetPasswordModal
        user={passwordTarget}
        onClose={() => setPasswordTarget(null)}
        onSuccess={handleSetPasswordSuccess}
      />

      <DeactivateUserModal
        user={deactivateTarget}
        onClose={() => setDeactivateTarget(null)}
        onSuccess={handleDeactivateSuccess}
        onError={(message) => setActionError(message)}
      />
    </Stack>
  );
}

export default UsersPage;
