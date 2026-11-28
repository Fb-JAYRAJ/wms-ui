import { useMemo, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Center,
  Group,
  Loader,
  Notification,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { locationsApi } from '../api/client';
import { ApiError } from '../api/errors';
import type { LoadOperationPayload } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useDocumentTitle } from '../utils/useDocumentTitle';
import { LoadPalletModal } from './map/LoadPalletModal';
import { PalletDetailsModal } from './map/PalletDetailsModal';
import { WarehouseGrid } from './map/WarehouseGrid';
import { getFreeStorageCodes } from './map/validation';

export function MapPage() {
  useDocumentTitle('Warehouse Map');
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canOperate = user?.role === 'technician' || user?.role === 'admin';

  const [loadOpened, setLoadOpened] = useState(false);
  const [loadInitialLocation, setLoadInitialLocation] = useState('');
  const [detailsLocationCode, setDetailsLocationCode] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  const {
    data: locations,
    isPending,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['locations'],
    queryFn: ({ signal }) => locationsApi.list({ signal }),
    refetchInterval: 3000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const freeLocationCodes = useMemo(
    () => (locations ? getFreeStorageCodes(locations) : []),
    [locations],
  );

  const occupiedCount = locations
    ? locations.filter((loc) => !loc.is_transfer_point && loc.code !== 'A1' && loc.pallet !== null).length
    : 0;

  const selectedLocation = useMemo(
    () => locations?.find((loc) => loc.code === detailsLocationCode) ?? null,
    [locations, detailsLocationCode],
  );

  async function refreshLocations() {
    await queryClient.invalidateQueries({ queryKey: ['locations'] });
    if (user?.role === 'admin') {
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    }
  }

  function openLoadDialog(preselectedLocation = '') {
    setLoadInitialLocation(preselectedLocation);
    setLoadOpened(true);
  }

  async function handleLoadSuccess(payload: LoadOperationPayload) {
    await refreshLocations();
    setLoadOpened(false);
    setNotification(`Loaded pallet ${payload.pallet_number} to ${payload.location}.`);
  }

  async function handleUnloadSuccess(locationCode: string) {
    await refreshLocations();
    setDetailsLocationCode(null);
    setNotification(`Unloaded pallet from ${locationCode} via A1.`);
  }

  const apiErrorDetail =
    error instanceof ApiError
      ? error.detail
      : 'Unable to reach the warehouse server. Showing last known map if available.';

  return (
    <Stack gap="md">
      <Group justify="space-between" align="center" wrap="wrap" gap="sm">
        <div>
          <Group gap="xs" align="center" wrap="wrap">
            <Title order={2}>Warehouse Map</Title>
            {isFetching && !isPending ? (
              <Badge
                variant="dot"
                color="blue"
                size="sm"
                data-testid="map-updating"
              >
                Updating
              </Badge>
            ) : null}
          </Group>
          {locations ? (
            <Text size="sm" c="gray.7">
              Occupied: {occupiedCount} / 24 • Free: {freeLocationCodes.length} / 24
            </Text>
          ) : null}
        </div>

        {canOperate ? (
          <Button
            data-testid="load-button"
            onClick={() => openLoadDialog('')}
          >
            Load pallet
          </Button>
        ) : null}
      </Group>

      {notification ? (
        <Notification
          color="teal"
          withBorder
          withCloseButton
          role="status"
          aria-live="polite"
          data-testid="map-notification"
          onClose={() => setNotification(null)}
        >
          {notification}
        </Notification>
      ) : null}

      {isError ? (
        <Alert
          color="red"
          variant="light"
          role="alert"
          aria-live="assertive"
          title="Unable to refresh warehouse locations"
          data-testid="map-error"
        >
          <Group justify="space-between" align="center" gap="sm" wrap="wrap">
            <Text size="sm">{apiErrorDetail}</Text>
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

      {isPending && !locations ? (
        <Center py="xl">
          <Group gap="sm">
            <Loader size="sm" aria-label="Loading warehouse map" />
            <Text size="sm" c="gray.7">
              Loading warehouse map...
            </Text>
          </Group>
        </Center>
      ) : null}

      {!isPending && !isError && locations && locations.length === 0 ? (
        <Text size="sm" c="gray.7" data-testid="map-empty">
          No warehouse locations are configured.
        </Text>
      ) : null}

      {locations && locations.length > 0 ? (
        <WarehouseGrid
          locations={locations}
          canOperate={canOperate}
          onSelectOccupiedCell={(code) => setDetailsLocationCode(code)}
          onSelectFreeCell={canOperate ? (code) => openLoadDialog(code) : undefined}
        />
      ) : null}

      {canOperate ? (
        <LoadPalletModal
          opened={loadOpened}
          initialLocation={loadInitialLocation}
          freeLocations={freeLocationCodes}
          onClose={() => setLoadOpened(false)}
          onSuccess={handleLoadSuccess}
          onConflictRefresh={refreshLocations}
        />
      ) : null}

      <PalletDetailsModal
        opened={Boolean(detailsLocationCode)}
        locationCode={detailsLocationCode}
        pallet={selectedLocation?.pallet ?? null}
        canOperate={canOperate}
        onClose={() => setDetailsLocationCode(null)}
        onUnloadSuccess={handleUnloadSuccess}
        onRefreshMap={refreshLocations}
      />
    </Stack>
  );
}
