import { Card, Stack, Text, Title } from '@mantine/core';
import { useAuth } from '../auth/AuthContext';

export function MapPage() {
  const { user } = useAuth();

  return (
    <Stack gap="md">
      <Title order={2}>Warehouse Map</Title>
      <Card withBorder padding="lg" radius="md">
        <Text size="sm" c="dimmed">
          Signed in as <strong>{user?.username}</strong> ({user?.role}). The 5x5
          warehouse storage grid (A1 transfer point and 24 storage bays) will be
          rendered here.
        </Text>
      </Card>
    </Stack>
  );
}
