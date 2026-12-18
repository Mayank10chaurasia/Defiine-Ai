import { useId, type ReactNode } from 'react';
import './dashboard.css';

export type Tone = 'neutral' | 'positive' | 'negative' | 'warning';
export type MetricDelta = { value: string; tone: Tone; comparison: string };
export type TrendPoint = { label: string; values: readonly number[] };
export type TrendSeries = { label: string; style: 'solid' | 'dashed' };
export type StatusItem = { id: string; title: string; description: string; tone: Tone; value: ReactNode; onAction?: () => void };
export type TableColumn<T> = { key: string; title: string; numeric?: boolean; render: (row: T) => ReactNode };

export function DashboardGrid({ children }: { children: ReactNode }) {
  return <section className="dc-container" aria-label="Dashboard metrics and activity"><div className="dc-grid">{children}</div></section>;
}

export function MetricCard({ title, period, metric, delta, trend, action }: { action?: { label: string; onClick: () => void }; trend?: readonly number[]; title: string; period?: number; metric: ReactNode; delta: MetricDelta }) {
  const id = useId();
  return <article className="dc-card dc-metric" aria-labelledby={id}>
    <h2 id={id} className="dc-metric-title">{title}</h2>
    <p className="dc-metric-value">{metric}{period && <span>Last {period} days</span>}
      {trend && trend.length>1 && <svg className="dc-mini-trend" viewBox="0 0 80 30" role="img" aria-label={title+' by interval: '+trend.join(', ')}>
        <polyline points={trend.map((v,i)=>(2+i*76/(trend.length-1))+','+(28-26*v/Math.max(1,...trend))).join(' ')} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"/>
      </svg>}
    </p>
    <p className="dc-metric-context"><span className={'dc-badge dc-tone-' + delta.tone}>{delta.value}</span><span>{delta.comparison}</span></p>
    {action && <button className="dc-metric-action" type="button" onClick={action.onClick}>{action.label}</button>}
  </article>;
}

function CardHeading({ id, title, description, action }: { id: string; title: string; description?: string; action?: ReactNode }) {
  return <header className="dc-card-heading"><div><h2 id={id}>{title}</h2>{description && <p>{description}</p>}</div>{action}</header>;
}

export function TrendCard({ title, description, filter, points, series }: {
  title: string; description?: string; filter: ReactNode; points: readonly TrendPoint[]; series: readonly TrendSeries[];
}) {
  const id = useId();
  const maxValue = Math.max(1, ...points.flatMap(p => p.values));
  const step = Math.max(1, Math.ceil(maxValue / 4));
  const peak = step * 4;
  const width = 640, height = 192;
  const x = (i: number) => 8 + i * (width - 16) / Math.max(1, points.length - 1);
  const y = (value: number) => 4 + (height - 8) * (1 - value / peak);
  const labelIndices = new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]);
  const noEvents = points.every(p => p.values.every(n => n === 0));
  const summary = noEvents ? 'No events in this period.' : series.map((s, i) => s.label + ': ' + points.reduce((sum, p) => sum + (p.values[i] ?? 0), 0) + ' total').join('. ');
  return <article className="dc-card dc-trend" aria-labelledby={id}>
    <CardHeading id={id} title={title} description={description} action={filter} />
    <ul className="dc-legend" aria-label="Chart series">{series.map(s => <li key={s.label}><span className={'dc-legend-line dc-line-' + s.style} aria-hidden="true" />{s.label}</li>)}</ul>
    <div className="dc-plot" role="img" aria-label={title + '. ' + summary + ' Exact values follow in the chart data table.'}>
      <div className="dc-axis" aria-hidden="true">{[4, 3, 2, 1, 0].map(t => <span key={t}>{t * step}</span>)}</div>
      <svg className="dc-chart" viewBox={'0 0 ' + width + ' ' + height} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        {[0, 1, 2, 3, 4].map(t => <line key={t} x1="0" x2={width} y1={y(t * step)} y2={y(t * step)} className="dc-gridline" vectorEffect="non-scaling-stroke" />)}
        {series.map((s, si) => <path key={s.label} d={points.map((p, i) => (i === 0 ? 'M' : 'L') + x(i) + ',' + y(p.values[si] ?? 0)).join(' ')} className={'dc-series dc-line-' + s.style} vectorEffect="non-scaling-stroke" />)}
      </svg>
      {noEvents && <span className="dc-chart-empty" aria-hidden="true">No activity in this period</span>}
    </div>
    <div className="dc-chart-labels" aria-hidden="true">{points.filter((_, i) => labelIndices.has(i)).map((p, i) => <span key={p.label + i}>{p.label}</span>)}</div>
    <details className="dc-chart-details"><summary>View chart data</summary><div className="dc-table-scroll" tabIndex={0} role="region" aria-label="Chart data table"><table className="dc-table"><caption className="dc-sr-only">{title} by reporting period</caption><thead><tr><th scope="col">Period</th>{series.map(s => <th key={s.label} scope="col" className="dc-number">{s.label}</th>)}</tr></thead><tbody>{points.map((p, i) => <tr key={i}><th scope="row">{p.label}</th>{series.map((s, j) => <td key={s.label} className="dc-number">{p.values[j] ?? 0}</td>)}</tr>)}</tbody></table></div></details>
  </article>;
}

export function StatusListCard({ title, description, items, footer }: { title: string; description?: string; items: readonly StatusItem[]; footer?: ReactNode }) {
  const id = useId();
  return <article className="dc-card dc-status" aria-labelledby={id}>
    <CardHeading id={id} title={title} description={description} />
    <ul className="dc-status-list">{items.map(item => <li key={item.id} data-stage={item.id}>
      <span className={'dc-dot dc-dot-' + item.tone} aria-hidden="true" />
      <span className="dc-status-copy"><strong>{item.title}</strong><small>{item.description}</small></span>
      {item.onAction ? <button className="dc-text-button dc-status-value" type="button" onClick={item.onAction}>{item.value}</button> : <span className="dc-status-value">{item.value}</span>}
    </li>)}</ul>
    {footer && <footer className="dc-status-footer">{footer}</footer>}
  </article>;
}

export function StatusBadge({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return <span className={'dc-badge dc-tone-' + tone}>{children}</span>;
}

export function DataTableCard<T>({ title, description, action, rows, columns, getKey, emptyMessage = 'No records to display.' }: {
  title: string; description?: string; action?: ReactNode; rows: readonly T[]; columns: readonly TableColumn<T>[]; getKey: (row: T) => string; emptyMessage?: string;
}) {
  const id = useId();
  return <article className="dc-card dc-summary" aria-labelledby={id}>
    <CardHeading id={id} title={title} description={description} action={action} />
    <div className="dc-table-scroll dc-summary-scroll" role="region" aria-label={title + ' table'} tabIndex={0}>
      <table className="dc-table"><caption className="dc-sr-only">{title}</caption><thead><tr>{columns.map(c => <th key={c.key} scope="col" className={c.numeric ? 'dc-number' : undefined}>{c.title}</th>)}</tr></thead>
        <tbody>{rows.length ? rows.map(row => <tr key={getKey(row)}>{columns.map((column, index) => index === 0 ? <th scope="row" key={column.key}>{column.render(row)}</th> : <td key={column.key} className={column.numeric ? 'dc-number' : undefined}>{column.render(row)}</td>)}</tr>) : <tr><td colSpan={columns.length} className="dc-empty">{emptyMessage}</td></tr>}</tbody>
      </table>
    </div>
  </article>;
}
