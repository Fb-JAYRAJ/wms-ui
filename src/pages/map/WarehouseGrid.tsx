import { Fragment } from 'react';
import { Group, Paper, Stack, Text } from '@mantine/core';
import type { LocationRecord } from '../../api/types';
import { GRID_COLS, GRID_ROWS } from './validation';
import classes from './WarehouseGrid.module.css';

interface WarehouseGridProps {
  locations: LocationRecord[];
  canOperate: boolean;
  onSelectOccupiedCell: (locationCode: string) => void;
  onSelectFreeCell?: (locationCode: string) => void;
}

function getLocationState(location: LocationRecord | undefined, code: string) {
  const isTransfer = Boolean(location?.is_transfer_point || code === 'A1');
  const pallet = location?.pallet ?? null;

  if (isTransfer) {
    return { kind: 'transfer' as const, pallet: null };
  }
  if (pallet) {
    return { kind: 'occupied' as const, pallet };
  }
  return { kind: 'free' as const, pallet: null };
}

export function WarehouseGrid({
  locations,
  canOperate,
  onSelectOccupiedCell,
  onSelectFreeCell,
}: WarehouseGridProps) {
  const locationMap = new Map(locations.map((loc) => [loc.code, loc]));

  return (
    <Stack gap="md" className={classes.gridWrapper}>
      <Paper withBorder p={{ base: 'xs', sm: 'md' }} radius="md">
        <div
          className={classes.grid}
          role="region"
          aria-label="Warehouse 5 by 5 floor map"
        >
          <div aria-hidden="true" />
          {GRID_COLS.map((col) => (
            <div key={`col-${col}`} className={classes.colHeader}>
              {col}
            </div>
          ))}

          {GRID_ROWS.map((row) => (
            <Fragment key={`row-${row}`}>
              <div className={classes.rowHeader}>{row}</div>
              {GRID_COLS.map((col) => {
                const code = `${col}${row}`;
                const location = locationMap.get(code);
                const state = getLocationState(location, code);

                if (state.kind === 'transfer') {
                  return (
                    <div
                      key={code}
                      data-testid={`cell-${code}`}
                      className={`${classes.cell} ${classes.cellTransfer}`}
                      aria-label={`${code} Transfer point`}
                    >
                      <span className={classes.cellCode}>{code}</span>
                      <span className={classes.cellStatus}>Transfer point</span>
                    </div>
                  );
                }

                if (state.kind === 'occupied') {
                  return (
                    <button
                      key={code}
                      type="button"
                      data-testid={`cell-${code}`}
                      className={`${classes.cell} ${classes.cellButton} ${classes.cellOccupied}`}
                      onClick={() => onSelectOccupiedCell(code)}
                      aria-label={`Location ${code}: Occupied by pallet ${state.pallet.pallet_number}. View details`}
                    >
                      <span className={classes.cellCode}>{code}</span>
                      <span className={classes.cellStatus}>Occupied</span>
                      <span
                        className={classes.palletNumber}
                        title={state.pallet.pallet_number}
                      >
                        {state.pallet.pallet_number}
                      </span>
                    </button>
                  );
                }

                if (canOperate && onSelectFreeCell) {
                  return (
                    <button
                      key={code}
                      type="button"
                      data-testid={`cell-${code}`}
                      className={`${classes.cell} ${classes.cellButton} ${classes.cellFree}`}
                      onClick={() => onSelectFreeCell(code)}
                      aria-label={`Location ${code}: Free. Load pallet`}
                    >
                      <span className={classes.cellCode}>{code}</span>
                      <span className={classes.cellStatus}>Free</span>
                    </button>
                  );
                }

                return (
                  <div
                    key={code}
                    data-testid={`cell-${code}`}
                    className={`${classes.cell} ${classes.cellFree}`}
                    aria-label={`Location ${code}: Free`}
                  >
                    <span className={classes.cellCode}>{code}</span>
                    <span className={classes.cellStatus}>Free</span>
                  </div>
                );
              })}
            </Fragment>
          ))}
        </div>
      </Paper>

      <Group gap="md" wrap="wrap" aria-label="Warehouse map legend">
        <Group gap={6} wrap="nowrap">
          <span className={`${classes.legendSwatch} ${classes.cellFree}`} />
          <Text size="xs">Free storage</Text>
        </Group>
        <Group gap={6} wrap="nowrap">
          <span className={`${classes.legendSwatch} ${classes.cellOccupied}`} />
          <Text size="xs">Occupied storage</Text>
        </Group>
        <Group gap={6} wrap="nowrap">
          <span className={`${classes.legendSwatch} ${classes.cellTransfer}`} />
          <Text size="xs">Transfer point (A1)</Text>
        </Group>
      </Group>
    </Stack>
  );
}
