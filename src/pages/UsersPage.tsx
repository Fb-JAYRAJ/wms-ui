import { Card, Stack, Text, Title } from '@mantine/core';

export function UsersPage() {
  return (
    <Stack gap="md">
      <Title order={2}>User Administration</Title>
      <Card withBorder padding="lg" radius="md">
        <Text size="sm" c="dimmed">
          Admin-only view for creating users, assigning auditor or technician
          roles, resetting passwords, and toggling account access.
        </Text>
      </Card>
    </Stack>
  );
}
