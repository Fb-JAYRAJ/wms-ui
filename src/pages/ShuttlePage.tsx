import {
  Alert,
  Badge,
  Button,
  Card,
  Center,
  Group,
  Loader,
  Progress,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { shuttleApi } from '../api/client';
import { ApiError } from '../api/errors';
import { formatKolkataDateTime } from '../utils/dateTime';
import { useDocumentTitle } from '../utils/useDocumentTitle';

function getStatusPresentation(rawStatus: string): {
  label: string;
  color: string;
} {
  const normalized = rawStatus.trim().toLowerCase();
  if (normalized === 'idle') {
    return { label: 'Idle', color: 'teal' };
  }
  if (normalized === 'active' || normalized === 'busy' || normalized === 'moving') {
    return {
      label: normalized.charAt(0).toUpperCase() + normalized.slice(1),
      color: 'blue',
    };
  }
  if (normalized === 'charging') {
    return { label: 'Charging', color: 'orange' };
  }
  if (normalized === 'error' || normalized === 'fault' || normalized === 'offline') {
    return {
      label: normalized.charAt(0).toUpperCase() + normalized.slice(1),
      color: 'red',
    };
  }
  return {
    label: rawStatus ? rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1) : 'Unknown',
    color: 'gray',
  };
}

function getBatteryColor(percent: number): string {
  if (percent >= 50) {
    return 'green';
  }
  if (percent >= 20) {
    return 'yellow';
  }
  return 'red';
}

export function ShuttlePage() {
  useDocumentTitle('Shuttle Status');
  const {
    data: shuttle,
    isPending,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['shuttle'],
    queryFn: ({ signal }) => shuttleApi.getStatus({ signal }),
    refetchInterval: 3000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const hasShuttle = Boolean(shuttle && shuttle.identifier);
  const statusInfo = shuttle?.status
    ? getStatusPresentation(shuttle.status)
    : { label: 'Unknown', color: 'gray' };
  const clampedBattery = shuttle
    ? Math.max(0, Math.min(100, shuttle.battery_percent))
    : 0;

  return (
    <Stack gap="md">
      <Group justify="space-between" align="center" wrap="wrap" gap="sm">
        <Group gap="xs" align="center" wrap="wrap">
          <Title order={2}>Shuttle Status</Title>
          {isFetching && !isPending ? (
            <Badge
              variant="dot"
              color="blue"
              size="sm"
              data-testid="shuttle-updating"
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
          title="Unable to load shuttle status"
          data-testid="shuttle-error"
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

      {isPending && !shuttle ? (
        <Center py="xl">
          <Group gap="sm">
            <Loader size="sm" aria-label="Loading shuttle status" />
            <Text size="sm" c="gray.7">
              Loading shuttle status...
            </Text>
          </Group>
        </Center>
      ) : null}

      {!isPending && !isError && !hasShuttle ? (
        <Card withBorder padding="lg" radius="md">
          <Text size="sm" c="gray.7" data-testid="shuttle-empty">
            No shuttle telemetry is currently available.
          </Text>
        </Card>
      ) : null}

      {hasShuttle && shuttle ? (
        <Card withBorder padding="lg" radius="md" maw={560}>
          <Stack gap="md">
            <Group justify="space-between" align="center" wrap="wrap" gap="sm">
              <div>
                <Text size="xs" c="gray.7" tt="uppercase">
                  Shuttle Identifier
                </Text>
                <Title order={3}>{shuttle.identifier}</Title>
              </div>
              <Badge
                size="lg"
                variant="light"
                color={statusInfo.color}
                data-testid="shuttle-status"
              >
                Status: {statusInfo.label}
              </Badge>
            </Group>

            <Stack gap={6} data-testid="shuttle-battery">
              <Group justify="space-between" align="center">
                <Text size="sm" fw={500}>
                  Battery level
                </Text>
                <Text size="sm" fw={700}>
                  {shuttle.battery_percent}%
                </Text>
              </Group>
              <Progress
                value={clampedBattery}
                color={getBatteryColor(shuttle.battery_percent)}
                size="lg"
                radius="md"
                aria-label={`Shuttle battery ${shuttle.battery_percent}%`}
              />
            </Stack>

            <Text size="xs" c="gray.7">
              Last updated (Asia/Kolkata): {formatKolkataDateTime(shuttle.updated_at)}
            </Text>
          </Stack>
        </Card>
      ) : null}
    </Stack>
  );
}
