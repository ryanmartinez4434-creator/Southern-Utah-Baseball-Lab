import React from 'react';
import { EmptyState } from './DashboardLayout';
import './assessment.css';

const departmentLabels = {
  athletic_performance: 'Athletic performance',
  baseball_performance: 'Baseball performance',
  pitching: 'Pitching development',
};

function formatValue(value, unit) {
  const maximumFractionDigits = unit === 'reps' ? 0 : 3;
  return `${Number(value).toLocaleString(undefined, { maximumFractionDigits })} ${unit}`;
}

function formatDate(value) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function groupResults(results) {
  const groups = new Map();
  results.forEach((result) => {
    const assessment = result.assessment;
    if (!assessment) return;
    if (!groups.has(assessment.id)) groups.set(assessment.id, { assessment, results: [] });
    groups.get(assessment.id).results.push(result);
  });
  return [...groups.values()].map((group) => ({
    ...group,
    results: [...group.results].sort((left, right) => (
      left.assessed_at.localeCompare(right.assessed_at)
      || left.created_at.localeCompare(right.created_at)
      || left.id.localeCompare(right.id)
    )),
  }));
}

export function summarizeAssessmentResults(results) {
  return groupResults(results).map(({ assessment, results: history }) => {
    const latest = history[history.length - 1];
    const personalBest = history.reduce((best, result) => (
      assessment.higher_is_better
        ? Number(result.value) > Number(best.value) ? result : best
        : Number(result.value) < Number(best.value) ? result : best
    ));
    return { assessment, history, latest, personalBest, isLatestPersonalBest: Number(latest.value) === Number(personalBest.value) };
  });
}

function TrendChart({ results, name, higherIsBetter }) {
  const values = results.map((result) => Number(result.value));
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const range = maximum - minimum || 1;
  const points = values.map((value, index) => ({
    x: values.length === 1 ? 300 : 24 + (index * 552) / (values.length - 1),
    y: 120 - ((value - minimum) / range) * 92,
  }));
  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');

  return (
    <div className="assessment-chart-wrap">
      <svg className="assessment-chart" viewBox="0 0 600 150" role="img" aria-label={`${name} history trend; points are colored by change from the previous result`}>
        <line x1="20" y1="121" x2="580" y2="121" />
        <path className="assessment-chart-line" d={path} />
        {points.map((point, index) => {
          const previousValue = values[index - 1];
          const change = index === 0 ? 0 : (values[index] - previousValue) * (higherIsBetter ? 1 : -1);
          const state = change > 0 ? 'improved' : change < 0 ? 'regressed' : 'neutral';
          return <circle className={`assessment-chart-point ${state}`} key={`${results[index].id}-point`} cx={point.x} cy={point.y} r="5" />;
        })}
      </svg>
      <div className="assessment-chart-dates"><span>{formatDate(results[0].assessed_at)}</span><span>{formatDate(results[results.length - 1].assessed_at)}</span></div>
      <div className="assessment-chart-legend" aria-label="Assessment change legend"><span><i className="improved" />Improvement</span><span><i className="regressed" />Regression</span><span><i className="neutral" />First or unchanged</span></div>
    </div>
  );
}

function AssessmentCard({ group }) {
  const { assessment, results } = group;
  const latest = results[results.length - 1];
  const previous = results.length > 1 ? results[results.length - 2] : null;
  const personalBest = results.reduce((best, result) => (
    assessment.higher_is_better
      ? Number(result.value) > Number(best.value) ? result : best
      : Number(result.value) < Number(best.value) ? result : best
  ));
  const baseline = results[0];
  const change = results.length > 1
    ? (Number(latest.value) - Number(baseline.value)) * (assessment.higher_is_better ? 1 : -1)
    : null;
  const improvement = change === null
    ? 'Need another result'
    : change > 0
      ? `+${formatValue(change, latest.measurement_unit)}`
      : change < 0
        ? `-${formatValue(Math.abs(change), latest.measurement_unit)}`
        : `No change · ${formatValue(0, latest.measurement_unit)}`;

  return (
    <article className="assessment-progress-card">
      <div className="assessment-progress-heading">
        <div><span className="portal-eyebrow">{departmentLabels[assessment.department] || assessment.department}</span><h3>{assessment.name}</h3></div>
        <span className="assessment-result-count">{results.length} {results.length === 1 ? 'result' : 'results'}</span>
      </div>
      {assessment.description && <p className="assessment-description">{assessment.description}</p>}
      <div className="assessment-metrics">
        <div><span>Latest</span><strong>{formatValue(latest.value, latest.measurement_unit)}</strong><small>{formatDate(latest.assessed_at)}</small></div>
        <div><span>Personal best</span><strong>{formatValue(personalBest.value, personalBest.measurement_unit)}</strong><small>{formatDate(personalBest.assessed_at)}</small></div>
        <div><span>Previous</span><strong>{previous ? formatValue(previous.value, previous.measurement_unit) : '—'}</strong><small>{previous ? formatDate(previous.assessed_at) : 'No earlier result'}</small></div>
        <div><span>Total improvement</span><strong className={change > 0 ? 'assessment-improved' : ''}>{improvement}</strong><small>{assessment.higher_is_better ? 'Higher is better' : 'Lower is better'}</small></div>
      </div>
      {results.length > 1 && <TrendChart results={results} name={assessment.name} higherIsBetter={assessment.higher_is_better} />}
      <details className="assessment-history">
        <summary>Assessment history <span>{results.length}</span></summary>
        <ol>{[...results].reverse().map((result) => (
          <li key={result.id}>
            <time dateTime={result.assessed_at}>{formatDate(result.assessed_at)}</time>
            <strong>{formatValue(result.value, result.measurement_unit)}</strong>
            {result.notes && <p>{result.notes}</p>}
          </li>
        ))}</ol>
      </details>
    </article>
  );
}

export function AssessmentProgress({ results, loading = false, error = '' }) {
  if (loading) return <div className="portal-loading" role="status">Loading assessment history…</div>;
  if (error) return <div className="portal-alert error" role="alert">{error}</div>;
  const groups = summarizeAssessmentResults(results).map(({ assessment, history }) => ({ assessment, results: history }));
  if (groups.length === 0) {
    return <EmptyState title="No assessment results yet" copy="Coach-recorded performance results will appear here as your history grows." />;
  }

  const orderedGroups = groups.sort((left, right) => (
    left.assessment.department.localeCompare(right.assessment.department)
    || left.assessment.name.localeCompare(right.assessment.name)
  ));
  const departmentGroups = [...new Set(orderedGroups.map((group) => group.assessment.department))];

  return (
    <div className="assessment-progress-list">
      {departmentGroups.map((department) => <section className="assessment-category" key={department}>
        <h3>{departmentLabels[department] || department}</h3>
        {orderedGroups.filter((group) => group.assessment.department === department).map((group) => <AssessmentCard key={group.assessment.id} group={group} />)}
      </section>)}
    </div>
  );
}