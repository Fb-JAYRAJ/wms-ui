import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Divider,
  Group,
  Modal,
  Stack,
  Text,
} from '@mantine/core';
import { operationsApi } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { PalletRecord } from '../../api/types';
import { formatKolkataDateTime, formatUserRef } from '../../utils/dateTime';

interface PalletDetailsModalProps {
  opened: boolean;
  locationCode: string | null;
  pallet: PalletRecord | null;
  canOperate: boolean;
  onClose: () => void;
  onUnloadSuccess: (locationCode: string) => Promise<void> | void;
  onRefreshMap: () => Promise<void> | void;
}

function DetailRow({ label, value }: { label: string; value: string | number }) {
  return (
    <Group justify="space-between" align="flex-start" gap="md" wrap="wrap">
      <Text size="sm" c="gray.7">
        {label}
      </Text>
      <Text size="sm" fw={500} style={{ wordBreak: 'break-word' }}>
        {value}
      </Text>
    </Group>
  );
}

export function PalletDetailsModal({
  opened,
  locationCode,
  pallet,
  canOperate,
  onClose,
  onUnloadSuccess,
  onRefreshMap,
}: PalletDetailsModalProps) {
  const [palletSnapshot, setPalletSnapshot] = useState<PalletRecord | null>(null);
  const [confirmingUnload, setConfirmingUnload] = useState(false);
  const [isUnloading, setIsUnloading] = useState(false);
  const [unloadError, setUnloadError] = useState<string | null>(null);

  useEffect(() => {
    if (opened && pallet) {
      setPalletSnapshot(pallet);
    }
  }, [opened, pallet]);

  useEffect(() => {
    if (opened) {
      setConfirmingUnload(false);
      setIsUnloading(false);
      setUnloadError(null);
    } else {
      setPalletSnapshot(null);
    }
  }, [opened, locationCode]);

  const activePallet = pallet ?? palletSnapshot;

  function handleClose() {
    if (isUnloading) {
      return;
    }
    onClose();
  }

  async function handleConfirmUnload() {
    if (!locationCode) {
      return;
    }
    setUnloadError(null);
    setIsUnloading(true);

    try {
      await operationsApi.unload({ location: locationCode });
      await onUnloadSuccess(locationCode);
    } catch (error) {
      setConfirmingUnload(false);
      if (error instanceof ApiError) {
        setUnloadError(error.detail);
        if (error.status === 409) {
          void onRefreshMap();
        }
      } else {
        setUnloadError('Unable to unload pallet. Please try again.');
      }
    } finally {
      setIsUnloading(false);
    }
  }

  return (
    <Modal.Root
      opened={opened}
      onClose={handleClose}
      size="md"
      centered
      xOffset="3vw"
      closeOnClickOutside={!isUnloading}
      closeOnEscape={!isUnloading}
    >
      <Modal.Overlay />
      <Modal.Content data-testid="details-dialog">
        <Modal.Header>
          <Modal.Title fw={600}>
            {locationCode ? `Location ${locationCode} details` : 'Pallet details'}
          </Modal.Title>
          <Modal.CloseButton
            disabled={isUnloading}
            aria-label="Close pallet details dialog"
          />
        </Modal.Header>
        <Modal.Body>
          <Stack gap="sm">
            {unloadError ? (
              <Alert
                color="red"
                role="alert"
                aria-live="assertive"
                variant="light"
                data-testid="unload-error"
              >
                {unloadError}
              </Alert>
            ) : null}

            {activePallet ? (
              <Stack gap="xs">
                <DetailRow label="Pallet number" value={activePallet.pallet_number} />
                <DetailRow label="Barcode" value={activePallet.barcode} />
                <DetailRow label="Item name" value={activePallet.item_name} />
                <DetailRow label="Quantity" value={activePallet.quantity} />
                <DetailRow
                  label="Location"
                  value={activePallet.location || locationCode || '—'}
                />
                <DetailRow
                  label="Loaded at (Asia/Kolkata)"
                  value={formatKolkataDateTime(activePallet.loaded_at)}
                />
                <DetailRow
                  label="Loaded by"
                  value={formatUserRef(activePallet.loaded_by)}
                />
              </Stack>
            ) : (
              <Text size="sm" c="gray.7">
                This location is currently empty.
              </Text>
            )}

            {canOperate && activePallet ? (
              <>
                <Divider my="xs" />
                {confirmingUnload ? (
                  <Alert color="orange" variant="light" title="Confirm unload">
                    <Stack gap="sm">
                      <Text size="sm">
                        Return pallet {activePallet.pallet_number} from{' '}
                        <strong>{locationCode}</strong> to A1 and remove it from
                        warehouse stock?
                      </Text>
                      <Group justify="flex-end" gap="xs">
                        <Button
                          variant="default"
                          size="xs"
                          disabled={isUnloading}
                          onClick={() => setConfirmingUnload(false)}
                        >
                          Cancel
                        </Button>
                        <Button
                          color="red"
                          size="xs"
                          data-testid="unload-confirm"
                          loading={isUnloading}
                          disabled={isUnloading}
                          onClick={handleConfirmUnload}
                        >
                          Confirm unload
                        </Button>
                      </Group>
                    </Stack>
                  </Alert>
                ) : (
                  <Group justify="space-between" gap="xs">
                    <Button
                      variant="default"
                      onClick={handleClose}
                      disabled={isUnloading}
                    >
                      Close
                    </Button>
                    <Button
                      color="red"
                      variant="light"
                      data-testid="unload-button"
                      onClick={() => {
                        setUnloadError(null);
                        setConfirmingUnload(true);
                      }}
                    >
                      Unload
                    </Button>
                  </Group>
                )}
              </>
            ) : (
              <Group justify="flex-end" mt="xs">
                <Button variant="default" onClick={handleClose}>
                  Close
                </Button>
              </Group>
            )}
          </Stack>
        </Modal.Body>
      </Modal.Content>
    </Modal.Root>
  );
}
