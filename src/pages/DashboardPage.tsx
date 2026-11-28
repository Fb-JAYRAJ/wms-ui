import { Alert, Card, Group, Loader, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { dashboardApi } from '../api/client';
import { ApiError } from '../api/errors';

export function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => dashboardApi.getSummary(),
  });

  return (
    <Stack gap="md">
      <Title order={2}>Auditor Dashboard</Title>

      {isLoading ? (
        <Group>
          <Loader size="sm" />
          <Text size="sm" c="dimmed">
            Loading occupancy metrics...
          </Text>
        </Group>
      ) : null}

      {error ? (
        <Alert color="red" variant="light">
          {error instanceof ApiError
            ? error.detail
            : 'Unable to load dashboard summary.'}
        </Alert>
      ) : null}

      {data ? (
        <>
          <SimpleGrid cols={{ base: 1, sm: 3 }}>
            <Card withBorder padding="md" radius="md">
              <Text size="xs" c="dimmed" tt="uppercase">
                Total Capacity
              </Text>
              <Text size="xl" fw={700}>
                {data.capacity}
              </Text>
            </Card>
            <Card withBorder padding="md" radius="md">
              <Text size="xs" c="dimmed" tt="uppercase">
                Occupied Bays
              </Text>
              <Text size="xl" fw={700}>
                {data.occupied}
              </Text>
            </Card>
            <Card withBorder padding="md" radius="md">
              <Text size="xs" c="dimmed" tt="uppercase">
                Free Bays
              </Text>
              <Text size="xl" fw={700}>
                {data.free}
              </Text>
            </Card>
          </SimpleGrid>

          <Card withBorder padding="md" radius="md">
            <Title order={4} mb="sm">
              7-Day Occupancy History
            </Title>
            <div style={{ width: '100%', height: 280 }}>
              <ResponsiveContainer
                width="100%"
                height={280}
                initialDimension={{ width: 600, height: 280 }}
              >
                <BarChart data={data.history}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="occupied" name="Occupied" fill="#e03131" />
                  <Bar dataKey="free" name="Free" fill="#2f9e44" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </>
      ) : null}
    </Stack>
  );
}
