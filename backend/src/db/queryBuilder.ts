export type Operator = '=' | '>=' | '<=' | 'in';

export interface Condition {
  column: string;
  op: Operator;
  value: unknown;
}

export interface SelectSpec {
  table: string;
  columns: string[];
  conditions: Condition[];
  groupBy?: string;
  orderBy?: string;
}

function renderCondition(condition: Condition): string {
  if (condition.op === 'in') {
    const values = Array.isArray(condition.value) ? condition.value : [condition.value];
    const list = values.map((v) => (typeof v === 'number' ? String(v) : `'${v}'`)).join(', ');
    return `${condition.column} IN (${list})`;
  }
  if (typeof condition.value === 'number') {
    return `${condition.column} ${condition.op} ${condition.value}`;
  }
  return `${condition.column} ${condition.op} '${condition.value}'`;
}

export function buildSelect(spec: SelectSpec): string {
  const parts = [`SELECT ${spec.columns.join(', ')} FROM ${spec.table}`];
  if (spec.conditions.length) {
    parts.push(`WHERE ${spec.conditions.map(renderCondition).join(' AND ')}`);
  }
  if (spec.groupBy) parts.push(`GROUP BY ${spec.groupBy}`);
  if (spec.orderBy) parts.push(`ORDER BY ${spec.orderBy}`);
  return parts.join(' ');
}
