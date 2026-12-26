// SPDX-License-Identifier: MIT
/*
 * A small add-on that is handed people: what decides its rows, as a package
 * ships it (one classic script, nothing imported).
 *
 *   stop   post     the stop of the posted row, found by its source: made once, and put right when posted again
 *          reverse  the stop is called off, and remembers the state it had
 *   away   post     the days a person is away, one row a request; put right when posted again
 *          reverse  taken back
 */
'use strict';

var STOP = ['name', 'email', 'phone', 'line1', 'town', 'note', 'window_from'];

function own(rows, input) {
  for (var i = 0; i < (rows || []).length; i += 1) if (String(rows[i].source_row) === String(input.source.row)) return rows[i];
  return null;
}

function stop(input) {
  var line = input.lines[0];
  var there = own(input.reads.stop, input);
  if (input.phase === 'reverse') return { rows: there === null ? [] : [{ op: 'update', table: 'stops', line: line.line, key: { id: there.id }, set: { state: 'cancelled', was_state: there.state === 'cancelled' ? there.was_state : there.state } }] };
  var set = {};
  for (var i = 0; i < STOP.length; i += 1) set[STOP[i]] = line.inputs[STOP[i]] === undefined ? null : line.inputs[STOP[i]];
  if (there === null) {
    set.source_table = input.source.table;
    set.source_row = String(input.source.row);
    set.state = 'waiting';
    return { rows: [{ op: 'insert', table: 'stops', line: line.line, values: set }] };
  }
  set.state = there.was_state || 'waiting';
  return { rows: [{ op: 'update', table: 'stops', line: line.line, key: { id: there.id }, set: set }] };
}

function away(input) {
  var line = input.lines[0];
  var there = own(input.reads.days, input);
  if (input.phase === 'reverse') return { rows: there === null ? [] : [{ op: 'update', table: 'days_off', line: line.line, key: { id: there.id }, set: { state: 'off' } }] };
  var set = { person_table: line.inputs.person.table, person_row: String(line.inputs.person.row), first_day: line.inputs.first_day, last_day: line.inputs.last_day, state: 'on' };
  if (there !== null) return { rows: [{ op: 'update', table: 'days_off', line: line.line, key: { id: there.id }, set: set }] };
  set.source_table = input.source.table;
  set.source_row = String(input.source.row);
  return { rows: [{ op: 'insert', table: 'days_off', line: line.line, values: set }] };
}

function rows(input) {
  if (input.settings && input.settings.misbehave === 'throw') throw new Error('told to throw');
  if (input.lines.length === 0) return { rows: [] };
  return input.action === 'away' ? away(input) : stop(input);
}

module.exports = { rows: rows };
