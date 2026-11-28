import type { LoadOperationPayload, LocationRecord } from '../../api/types';

export const GRID_COLS = ['A', 'B', 'C', 'D', 'E'] as const;
export const GRID_ROWS = [1, 2, 3, 4, 5] as const;
export const LOCATION_CODE_PATTERN = /^[A-E][1-5]$/;
export const MAX_PALLET_NUMBER_LENGTH = 50;
export const MAX_BARCODE_LENGTH = 50;
export const MAX_ITEM_NAME_LENGTH = 120;
export const MIN_QUANTITY = 1;
export const MAX_QUANTITY = 100000;

export interface LoadFormValues {
  pallet_number: string;
  barcode: string;
  item_name: string;
  quantity: string;
  location: string;
}

export type LoadFieldName = keyof LoadFormValues;
export type LoadFieldErrors = Partial<Record<LoadFieldName, string>>;

export function getFreeStorageCodes(locations: LocationRecord[]): string[] {
  const byCode = new Map(locations.map((loc) => [loc.code, loc]));
  const freeCodes: string[] = [];

  for (const row of GRID_ROWS) {
    for (const col of GRID_COLS) {
      const code = `${col}${row}`;
      const loc = byCode.get(code);
      if (loc && !loc.is_transfer_point && code !== 'A1' && loc.pallet === null) {
        freeCodes.push(code);
      }
    }
  }

  return freeCodes;
}

export function validateLoadForm(
  values: LoadFormValues,
  freeLocationCodes: readonly string[],
): { fieldErrors: LoadFieldErrors; payload: LoadOperationPayload | null } {
  const fieldErrors: LoadFieldErrors = {};

  const palletNumber = values.pallet_number.trim();
  const barcode = values.barcode.trim();
  const itemName = values.item_name.trim();
  const quantityRaw = values.quantity.trim();
  const location = values.location.trim().toUpperCase();

  if (!palletNumber) {
    fieldErrors.pallet_number = 'Pallet number is required.';
  } else if (palletNumber.length > MAX_PALLET_NUMBER_LENGTH) {
    fieldErrors.pallet_number = `Pallet number must be at most ${MAX_PALLET_NUMBER_LENGTH} characters.`;
  }

  if (!barcode) {
    fieldErrors.barcode = 'Barcode is required.';
  } else if (barcode.length > MAX_BARCODE_LENGTH) {
    fieldErrors.barcode = `Barcode must be at most ${MAX_BARCODE_LENGTH} characters.`;
  }

  if (!itemName) {
    fieldErrors.item_name = 'Item name is required.';
  } else if (itemName.length > MAX_ITEM_NAME_LENGTH) {
    fieldErrors.item_name = `Item name must be at most ${MAX_ITEM_NAME_LENGTH} characters.`;
  }

  let parsedQuantity = 0;
  if (!quantityRaw) {
    fieldErrors.quantity = 'Quantity is required.';
  } else if (!/^-?\d+$/.test(quantityRaw)) {
    fieldErrors.quantity = `Quantity must be a whole number between ${MIN_QUANTITY} and ${MAX_QUANTITY}.`;
  } else {
    parsedQuantity = Number(quantityRaw);
    if (
      !Number.isInteger(parsedQuantity) ||
      parsedQuantity < MIN_QUANTITY ||
      parsedQuantity > MAX_QUANTITY
    ) {
      fieldErrors.quantity = `Quantity must be a whole number between ${MIN_QUANTITY} and ${MAX_QUANTITY}.`;
    }
  }

  if (!location) {
    fieldErrors.location = 'Destination location is required.';
  } else if (!LOCATION_CODE_PATTERN.test(location) || location === 'A1') {
    fieldErrors.location = 'Select a valid storage location (A1 is the transfer point).';
  } else if (!freeLocationCodes.includes(location)) {
    fieldErrors.location = 'Selected location is not currently free.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors, payload: null };
  }

  return {
    fieldErrors,
    payload: {
      pallet_number: palletNumber,
      barcode,
      item_name: itemName,
      quantity: parsedQuantity,
      location,
    },
  };
}
