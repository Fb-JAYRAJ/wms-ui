import { Button, Card, Stack, Text, Title } from '@mantine/core';
import { Link } from 'react-router';
import { useDocumentTitle } from '../utils/useDocumentTitle';

export function NotFoundPage() {
  useDocumentTitle('Page Not Found');

  return (
    <Stack gap="md" maw={520}>
      <Title order={2}>Page Not Found</Title>
      <Card withBorder padding="lg" radius="md" data-testid="not-found-page">
        <Stack gap="sm" align="flex-start">
          <Text size="sm" c="gray.7">
            The requested page does not exist. Return to the warehouse floor map to
            continue.
          </Text>
          <Button component={Link} to="/map" variant="light">
            Back to Warehouse Map
          </Button>
        </Stack>
      </Card>
    </Stack>
  );
}
