import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress } from '@mui/material';
import { Download } from '@mui/icons-material';
import { format, parseISO } from 'date-fns';
import api, { downloadExport } from '../../api';
import apiErrorMessage from '../../apiError';
import AdminNavbar from '../../Component/AdminNavbar';
import SideLayout from '../../Component/SideLayout';
import { useNotify } from '../../Component/Feedback';
import './AdminDash.css';

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const formatCount = (n) => (n >= 10000 ? compact.format(n) : n.toLocaleString('en-IN'));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '0%');

// Categorical slots 1-3, fixed order (see AdminDash.css)
const LLR_PARTS = [
  { key: 'Pending', color: 'var(--series-1)' },
  { key: 'Approved', color: 'var(--series-2)' },
  { key: 'Rejected', color: 'var(--series-3)' },
];

const EXPORTS = [
  { dataset: 'users', label: 'Users' },
  { dataset: 'learner-licenses', label: "Learner's licenses" },
  { dataset: 'driving-licenses', label: 'Driving licenses' },
  { dataset: 'driving-tests', label: 'Driving tests' },
];

const StatTile = ({ label, value, note, children }) => (
  <section className="card" aria-label={label}>
    <p className="tile-label">{label}</p>
    <p className="tile-value">{value}</p>
    {children}
    {note && <p className="tile-note">{note}</p>}
  </section>
);

/* One whole split into parts: a thin bar (no text) above a list that names and counts each part */
const LlrStatus = ({ counts }) => {
  const total = LLR_PARTS.reduce((sum, p) => sum + counts[p.key], 0);
  const summary = LLR_PARTS.map((p) => `${p.key} ${counts[p.key]} (${percent(counts[p.key], total)})`).join(', ');
  return (
    <section className="card">
      <h2>Learner's license applications</h2>
      {total ? (
        <div className="segbar" role="img" aria-label={`By status: ${summary}`}>
          {LLR_PARTS.filter((p) => counts[p.key] > 0).map((p) => (
            <div key={p.key} className="segbar-part" style={{ flexGrow: counts[p.key], background: p.color }} />
          ))}
        </div>
      ) : (
        <div className="segbar-empty" />
      )}
      <ul className="keylist">
        {LLR_PARTS.map((p) => (
          <li key={p.key}>
            <span className="swatch" style={{ background: p.color }} aria-hidden="true" />
            <span>{p.key}</span>
            <span className="key-count">{formatCount(counts[p.key])}</span>
            <span className="key-share">{percent(counts[p.key], total)}</span>
          </li>
        ))}
      </ul>
      <p className="card-note">
        {plural(total, 'application')} in total. <Link to="/admin/manage-llr">Manage LLR</Link>
      </p>
    </section>
  );
};

/* Single series: tests booked per day. Hover or keyboard focus shows each day; the table view shows all. */
const UpcomingTests = ({ days }) => {
  const [active, setActive] = useState(null); // index of the hovered/focused day
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((sum, d) => sum + d.count, 0);
  const describe = (d) => `${format(parseISO(d.date), 'EEE, d MMM')}: ${plural(d.count, 'test')}`;

  return (
    <section className="card">
      <div className="chart-head">
        <h2>Driving tests booked, next 14 days</h2>
        <button type="button" className="linkish" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable}>
          {asTable ? 'Show as chart' : 'Show as table'}
        </button>
      </div>

      {asTable ? (
        <table className="datatable">
          <caption className="visually-hidden">Driving tests booked per day</caption>
          <thead>
            <tr><th scope="col">Day</th><th scope="col">Tests</th></tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}><td>{format(parseISO(d.date), 'EEE, d MMM')}</td><td>{d.count}</td></tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
          <div className="columns" onMouseLeave={() => setActive(null)}>
            {days.map((d, i) => (
              <div
                key={d.date}
                className="column-slot"
                tabIndex={0}
                aria-label={describe(d)}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              >
                {d.count > 0 && <div className="column" style={{ height: `${(d.count / max) * 100}%` }} />}
              </div>
            ))}
            {active !== null && (
              <div
                className="tooltip"
                role="status"
                style={{
                  left: `${((active + 0.5) / days.length) * 100}%`,
                  top: `${100 - (days[active].count / max) * 100}%`,
                }}
              >
                <strong>{plural(days[active].count, 'test')}</strong>
                {format(parseISO(days[active].date), 'EEE, d MMM')}
              </div>
            )}
          </div>
          <div className="column-axis" aria-hidden="true">
            {days.map((d) => (
              <span key={d.date}>{format(parseISO(d.date), 'd')}</span>
            ))}
          </div>
        </>
      )}
      <p className="card-note">
        {plural(total, 'test')} booked from {format(parseISO(days[0].date), 'd MMM')} to{' '}
        {format(parseISO(days[days.length - 1].date), 'd MMM')}.
      </p>
    </section>
  );
};

const NeedsAttention = ({ attention }) => {
  const waiting = attention.passedWithoutLicense;
  const stale = attention.stalePending;
  const expiring = attention.expiring;
  const expiringLinks = [
    { count: expiring.learnerLicenses, one: "learner's license", to: '/admin/manage-llr', page: 'Manage LLR' },
    { count: expiring.drivingLicenses, one: 'driving license', to: '/admin/manage-dl', page: 'Manage DL' },
  ].filter((e) => e.count > 0);
  if (!waiting.length && !stale.count && !expiringLinks.length) {
    return (
      <section className="card">
        <h2>Needs attention</h2>
        <p className="all-clear">Nothing needs attention right now.</p>
      </section>
    );
  }
  return (
    <section className="card">
      <h2>Needs attention</h2>
      <ul className="attention">
        {stale.count > 0 && (
          <li>
            <span className="attention-flag">Waiting</span>
            {plural(stale.count, 'application')} pending for over {stale.olderThanDays} days.{' '}
            <Link to="/admin/manage-llr">Review in Manage LLR</Link>
          </li>
        )}
        {expiringLinks.map((e) => (
          <li key={e.to}>
            <span className="attention-flag">Expiring</span>
            {plural(e.count, e.one)} {e.count === 1 ? 'expires' : 'expire'} within {expiring.withinDays} days.{' '}
            {!expiring.remindersOn && 'Email reminders are off. '}
            <Link to={e.to}>See {e.page}</Link>
          </li>
        ))}
        {waiting.map((w) => (
          <li key={w.test_id}>
            <span className="attention-flag">No license</span>
            {w.name} (LLR {w.LLR_no}) passed on {format(parseISO(w.test_date), 'd MMM yyyy')}
            {w.missingContact ? ', but their LLR has no contact number. ' : ', but no license was issued. '}
            <Link to="/admin/manage-dl">Issue from Manage DL</Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

const Exports = () => {
  const notify = useNotify();
  const [busy, setBusy] = useState(null);

  const download = async (dataset) => {
    setBusy(dataset);
    try {
      const filename = await downloadExport(dataset);
      notify.success(`Downloaded ${filename}`);
    } catch (err) {
      notify.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="card">
      <h2>Export as CSV</h2>
      <div className="export-buttons">
        {EXPORTS.map((e) => (
          <Button
            key={e.dataset}
            variant="outlined"
            startIcon={busy === e.dataset ? <CircularProgress size={16} /> : <Download />}
            disabled={busy !== null}
            onClick={() => download(e.dataset)}
          >
            {e.label}
          </Button>
        ))}
      </div>
      <p className="card-note">Files open in Excel or Google Sheets. They contain personal data: store them carefully.</p>
    </section>
  );
};

const AdminDash = () => {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const { data } = await api.get('/admin/stats');
      setStats(data);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not load the dashboard.'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const next7 = stats ? stats.tests.upcomingByDay.slice(0, 7).reduce((sum, d) => sum + d.count, 0) : 0;
  const results = stats?.tests.results;

  return (
    <SideLayout navbar={<AdminNavbar />} tinted>
      <div className="viz-root">
        <header className="dash-header">
          <h1>Dashboard</h1>
          {stats && <p>Live figures from the database</p>}
        </header>

        {error && (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Retry</Button>} sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {!stats && !error && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }} role="status" aria-label="Loading dashboard">
            <CircularProgress />
          </Box>
        )}

        {stats && (
          <>
            <div className="dash-grid">
              <StatTile
                label="Pending learner's license applications"
                value={formatCount(stats.learnerLicenses.Pending)}
                note={
                  stats.attention.stalePending.count
                    ? `${stats.attention.stalePending.count} waiting over ${stats.attention.stalePending.olderThanDays} days`
                    : 'None waiting over 2 weeks'
                }
              />
              <StatTile
                label="Driving tests in the next 7 days"
                value={formatCount(next7)}
                note={`${plural(stats.tests.upcomingByDay[0].count, 'test')} today`}
              />
              <StatTile
                label={`Pass rate, last ${results.windowDays} days`}
                value={stats.tests.passRate === null ? '–' : `${Math.round(stats.tests.passRate * 100)}%`}
                note={`${results.Passed} passed, ${results.Failed} failed`}
              >
                {stats.tests.passRate !== null && (
                  <div
                    className="meter"
                    role="meter"
                    aria-label="Pass rate"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(stats.tests.passRate * 100)}
                  >
                    <div className="meter-fill" style={{ width: `${stats.tests.passRate * 100}%` }} />
                  </div>
                )}
              </StatTile>
              <StatTile
                label="Driving licenses issued, last 30 days"
                value={formatCount(stats.licenses.issued30Days)}
                note={`${formatCount(stats.licenses.active)} active in total`}
              />
            </div>

            <div className="dash-row">
              <LlrStatus counts={stats.learnerLicenses} />
              <UpcomingTests days={stats.tests.upcomingByDay} />
            </div>

            <div className="dash-row">
              <NeedsAttention attention={stats.attention} />
              <Exports />
            </div>
          </>
        )}
      </div>
    </SideLayout>
  );
};

export default AdminDash;
