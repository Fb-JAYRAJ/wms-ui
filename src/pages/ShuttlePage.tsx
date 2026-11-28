import { Card, Stack, Text, Title } from '@mantine/core';

export function ShuttlePage() {
  return (
    <Stack gap="md">
      <Title order={2}>Shuttle Status</Title>
      <Card withBorder padding="lg" radius="md">
        <Text size="sm" c="dimmed">
          Shuttle identifier, operational status, and battery level will be
          displayed here for all authenticated roles.
        </Text>
      </Card>
    </Stack>
  );
}
