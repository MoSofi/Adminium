// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A figure's Excel file: the server writes the workbook from the table the card shows (the same writer a table
 * export uses), and the browser saves it.
 */
import type { FigureFile } from '@adminium/widgets';

import { csrfHeaders } from '../app/api.js';

export async function downloadFigureExcel(file: FigureFile): Promise<void> {
  const columns = file.table.headers.map((header, n) => ({ key: `c${String(n)}`, header, numeric: file.table.numeric[n] === true }));
  const rows = file.table.rows.map((row) =>
    Object.fromEntries(row.map((cell, n) => [`c${String(n)}`, file.table.numeric[n] === true && cell !== '' && Number.isFinite(Number(cell)) ? Number(cell) : cell])),
  );
  const reply = await fetch('/api/v1/analytics/figures/xlsx', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...csrfHeaders() },
    body: JSON.stringify({ title: file.title.slice(0, 120) || 'Figure', columns, rows }),
  });
  if (!reply.ok) throw new Error(`The workbook could not be made (${String(reply.status)}).`);
  const url = URL.createObjectURL(await reply.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `${file.title.replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 80) || 'figure'}.xlsx`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
