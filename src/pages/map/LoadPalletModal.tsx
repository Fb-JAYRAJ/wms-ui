import { useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
  Button,
  Group,
  Modal,
  NativeSelect,
  Stack,
  TextInput,
} from '@mantine/core';
import { operationsApi } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { LoadOperationPayload } from '../../api/types';
import {
  validateLoadForm,
  type LoadFieldErrors,
  type LoadFieldName,
  type LoadFormValues,
} from './validation';

interface LoadPalletModalProps {
  opened: boolean;
  initialLocation?: string;
  freeLocations: string[];
  onClose: () => void;
  onSuccess: (payload: LoadOperationPayload) => Promise<void> | void;
  onConflictRefresh: () => Promise<void> | void;
}

const EMPTY_FORM: LoadFormValues = {
  pallet_number: '',
  barcode: '',
  item_name: '',
  quantity: '',
  location: '',
};

const FIELD_KEYS: readonly LoadFieldName[] = [
  'pallet_number',
  'barcode',
  'item_name',
  'quantity',
  'location',
];

function mapApiFieldErrors(raw: Record<string, string[]>): LoadFieldErrors {
  const mapped: LoadFieldErrors = {};
  for (const field of FIELD_KEYS) {
    const message = raw[field]?.[0];
    if (message) {
      mapped[field] = message;
    }
  }
  return mapped;
}

export function LoadPalletModal({
  opened,
  initialLocation = '',
  freeLocations,
  onClose,
  onSuccess,
  onConflictRefresh,
}: LoadPalletModalProps) {
  const [values, setValues] = useState<LoadFormValues>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<LoadFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (opened) {
      setValues({
        ...EMPTY_FORM,
        location:
          initialLocation && freeLocations.includes(initialLocation)
            ? initialLocation
            : '',
      });
      setFieldErrors({});
      setFormError(null);
      setIsSubmitting(false);
    }
    // Reset only when the modal opens or initialLocation changes on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, initialLocation]);

  function updateField(field: LoadFieldName, value: string) {
    setValues((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function handleClose() {
    if (isSubmitting) {
      return;
    }
    onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const validation = validateLoadForm(values, freeLocations);
    if (!validation.payload) {
      setFieldErrors(validation.fieldErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      await operationsApi.load(validation.payload);
      await onSuccess(validation.payload);
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.detail);
        setFieldErrors(mapApiFieldErrors(error.field_errors));
        if (error.status === 409 && error.code === 'location_occupied') {
          void onConflictRefresh();
        }
      } else {
        setFormError('Unable to load pallet. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const locationOptions = [
    {
      value: '',
      label:
        freeLocations.length > 0
          ? 'Select a free location'
          : 'No free storage locations available',
    },
    ...(values.location && !freeLocations.includes(values.location)
      ? [{ value: values.location, label: `${values.location} (no longer free)` }]
      : []),
    ...freeLocations.map((code) => ({ value: code, label: code })),
  ];

  return (
    <Modal.Root
      opened={opened}
      onClose={handleClose}
      size="md"
      centered
      xOffset="3vw"
      closeOnClickOutside={!isSubmitting}
      closeOnEscape={!isSubmitting}
    >
      <Modal.Overlay />
      <Modal.Content data-testid="load-dialog">
        <Modal.Header>
          <Modal.Title fw={600}>Load pallet</Modal.Title>
          <Modal.CloseButton
            disabled={isSubmitting}
            aria-label="Close load pallet dialog"
          />
        </Modal.Header>
        <Modal.Body>
          <form onSubmit={handleSubmit} noValidate>
            <Stack gap="sm">
              {formError ? (
                <Alert
                  color="red"
                  role="alert"
                  aria-live="assertive"
                  variant="light"
                  data-testid="load-error"
                >
                  {formError}
                </Alert>
              ) : null}

              <TextInput
                label="Pallet number"
                name="pallet_number"
                required
                data-autofocus
                data-testid="load-pallet-number"
                value={values.pallet_number}
                onChange={(e) => updateField('pallet_number', e.currentTarget.value)}
                error={fieldErrors.pallet_number}
              />

              <TextInput
                label="Barcode"
                name="barcode"
                required
                data-testid="load-barcode"
                value={values.barcode}
                onChange={(e) => updateField('barcode', e.currentTarget.value)}
                error={fieldErrors.barcode}
              />

              <TextInput
                label="Item name"
                name="item_name"
                required
                data-testid="load-item-name"
                value={values.item_name}
                onChange={(e) => updateField('item_name', e.currentTarget.value)}
                error={fieldErrors.item_name}
              />

              <TextInput
                label="Quantity"
                name="quantity"
                inputMode="numeric"
                required
                data-testid="load-quantity"
                value={values.quantity}
                onChange={(e) => updateField('quantity', e.currentTarget.value)}
                error={fieldErrors.quantity}
              />

              <NativeSelect
                label="Destination location"
                name="location"
                required
                data-testid="load-location"
                data={locationOptions}
                value={values.location}
                onChange={(e) => updateField('location', e.currentTarget.value)}
                error={fieldErrors.location}
              />

              <Group justify="flex-end" mt="xs" gap="xs">
                <Button
                  type="button"
                  variant="default"
                  onClick={handleClose}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  data-testid="load-submit"
                  loading={isSubmitting}
                  disabled={isSubmitting}
                >
                  Load pallet
                </Button>
              </Group>
            </Stack>
          </form>
        </Modal.Body>
      </Modal.Content>
    </Modal.Root>
  );
}
