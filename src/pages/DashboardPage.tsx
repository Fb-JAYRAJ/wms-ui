import type { CSSProperties } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Center,
  Group,
  Loader,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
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
import {
  formatKolkataDateTime,
  formatKolkataShortDate,
  formatUserRef,
} from '../utils/dateTime';
import { useDocumentTitle } from '../utils/useDocumentTitle';

const SR_ONLY_STYLE: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

function getMovementBadge(type: string): { label: string; color: string } {
  const normalized = type.trim().toLowerCase();
  if (normalized === 'load') {
    return { label: 'Load', color: 'teal' };
  }
  if (normalized === 'unload') {
    return { label: 'Unload', color: 'orange' };
  }
  return {
    label: type ? type.charAt(0).toUpperCase() + type.slice(1) : 'Unknown',
    color: 'gray',
  };
}

export function DashboardPage() {
  useDocumentTitle('Auditor Dashboard');
  const {
    data,
    isPending,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['dashboard'],
    queryFn: ({ signal }) => dashboardApi.getSummary({ signal }),
    refetchInterval: 3000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const chartData = (data?.history ?? []).map((point) => ({
    ...point,
    dateLabel: formatKolkataShortDate(point.date),
  }));

  const chartAriaSummary = chartData.length
    ? `7-day warehouse occupancy in Asia/Kolkata: ${chartData
        .map((pt) => `${pt.dateLabel}: ${pt.occupied} occupied, ${pt.free} free`)
        .join('; ')}`
    : 'No 7-day occupancy history available.';

  const palletsSummary = data?.pallets_summary;
  const oldestPallet = palletsSummary?.oldest_stored_pallet ?? null;
  const recentMovements = data?.recent_movements ?? [];

  return (
    <Stack gap="md">
      <Group justify="space-between" align="center" wrap="wrap" gap="sm">
        <Group gap="xs" align="center" wrap="wrap">
          <Title order={2}>Auditor Dashboard</Title>
          {isFetching && !isPending ? (
            <Badge
              variant="dot"
              color="blue"
              size="sm"
              data-testid="dashboard-updating"
            >
              Updating
            </Badge>
          ) : null}
        </Group>
      </Group>

      {isError ? (
        <Alert
          color="red"
          variant="light"
          role="alert"
          aria-live="assertive"
          title="Unable to load dashboard summary"
          data-testid="dashboard-error"
        >
          <Group justify="space-between" align="center" gap="sm" wrap="wrap">
            <Text size="sm">
              {error instanceof ApiError
                ? error.detail
                : 'Unable to reach the warehouse server.'}
            </Text>
            <Button
              size="xs"
              variant="outline"
              color="red"
              onClick={() => void refetch()}
            >
              Retry
            </Button>
          </Group>
        </Alert>
      ) : null}

      {isPending && !data ? (
        <Center py="xl">
          <Group gap="sm">
            <Loader size="sm" aria-label="Loading dashboard metrics" />
            <Text size="sm" c="gray.7">
              Loading occupancy metrics...
            </Text>
          </Group>
        </Center>
      ) : null}

      {data ? (
        <>
          <SimpleGrid cols={{ base: 1, sm: 3 }}>
            <Card withBorder padding="md" radius="md">
              <Text size="xs" c="gray.7" tt="uppercase">
                Total Capacity
              </Text>
              <Text size="xl" fw={700} data-testid="dashboard-capacity">
                {data.capacity}
              </Text>
            </Card>
            <Card withBorder padding="md" radius="md">
              <Text size="xs" c="gray.7" tt="uppercase">
                Occupied Bays
              </Text>
              <Text size="xl" fw={700} c="#9b1c1c" data-testid="dashboard-occupied">
                {data.occupied}
              </Text>
            </Card>
            <Card withBorder padding="md" radius="md">
              <Text size="xs" c="gray.7" tt="uppercase">
                Free Bays
              </Text>
              <Text size="xl" fw={700} c="#14532d" data-testid="dashboard-free">
                {data.free}
              </Text>
            </Card>
          </SimpleGrid>

          <Card withBorder padding="md" radius="md">
            <Title order={4} mb="xs">
              7-Day Occupancy History (Asia/Kolkata)
            </Title>
            <div
              data-testid="dashboard-chart"
              role="region"
              aria-label={chartAriaSummary}
              style={{ width: '100%', overflowX: 'auto' }}
            >
              <div style={{ minWidth: 460, width: '100%', height: 280 }}>
                <ResponsiveContainer
                  width="100%"
                  height={280}
                  initialDimension={{ width: 600, height: 280 }}
                >
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="dateLabel" interval={0} />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="occupied" name="Occupied" fill="#c92a2a" />
                    <Bar dataKey="free" name="Free" fill="#2b8a3e" />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div style={SR_ONLY_STYLE}>
                <table>
                  <caption>7-day warehouse occupancy history (Asia/Kolkata)</caption>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Occupied</th>
                      <th>Free</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chartData.map((pt) => (
                      <tr key={pt.date}>
                        <td>{pt.dateLabel}</td>
                        <td>{pt.occupied}</td>
                        <td>{pt.free}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <Text size="xs" c="gray.7" mt="xs">
              Each past day shows end-of-day (23:59:59 IST, Asia/Kolkata) occupancy;
              today reflects live warehouse occupancy.
            </Text>
          </Card>

          <Card
            withBorder
            padding="md"
            radius="md"
            data-testid="dashboard-pallets-summary"
          >
            <Title order={4} mb="sm">
              Pallets Summary
            </Title>
            <SimpleGrid cols={{ base: 1, sm: 3 }}>
              <div>
                <Text size="xs" c="gray.7" tt="uppercase">
                  Total Stored Units
                </Text>
                <Text size="lg" fw={700}>
                  {palletsSummary?.total_stored_units ?? 0}
                </Text>
              </div>
              <div>
                <Text size="xs" c="gray.7" tt="uppercase">
                  Distinct Items
                </Text>
                <Text size="lg" fw={700}>
                  {palletsSummary?.distinct_items ?? 0}
                </Text>
              </div>
              <div>
                <Text size="xs" c="gray.7" tt="uppercase">
                  Oldest Stored Pallet
                </Text>
                {oldestPallet ? (
                  <Stack gap={2}>
                    <Text size="sm" fw={600}>
                      {oldestPallet.pallet_number} ({oldestPallet.location})
                    </Text>
                    <Text size="xs" c="gray.7">
                      {oldestPallet.item_name} • Qty {oldestPallet.quantity} • Loaded{' '}
                      {formatKolkataDateTime(oldestPallet.loaded_at)}
                    </Text>
                  </Stack>
                ) : (
                  <Text size="sm" c="gray.7">
                    No stored pallets.
                  </Text>
                )}
              </div>
            </SimpleGrid>
          </Card>

          <Card withBorder padding="md" radius="md">
            <Title order={4} mb="sm">
              Recent Movements (Asia/Kolkata)
            </Title>
            {recentMovements.length === 0 ? (
              <Text size="sm" c="gray.7" data-testid="dashboard-movements">
                No recent movements recorded.
              </Text>
            ) : (
              <Table.ScrollContainer minWidth={560}>
                <Table
                  striped
                  highlightOnHover
                  withTableBorder
                  data-testid="dashboard-movements"
                >
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Time (IST)</Table.Th>
                      <Table.Th>Type</Table.Th>
                      <Table.Th>Location</Table.Th>
                      <Table.Th>Pallet Number</Table.Th>
                      <Table.Th>User</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {recentMovements.map((movement) => {
                      const badge = getMovementBadge(movement.type);
                      return (
                        <Table.Tr key={movement.id}>
                          <Table.Td>{formatKolkataDateTime(movement.created_at)}</Table.Td>
                          <Table.Td>
                            <Badge size="sm" variant="light" color={badge.color}>
                              {badge.label}
                            </Badge>
                          </Table.Td>
                          <Table.Td>{movement.location_code}</Table.Td>
                          <Table.Td>{movement.pallet_number}</Table.Td>
                          <Table.Td>{formatUserRef(movement.user)}</Table.Td>
                        </Table.Tr>
                      );
                    })}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            )}
          </Card>
        </>
      ) : null}
    </Stack>
  );
}

export default DashboardPage;
