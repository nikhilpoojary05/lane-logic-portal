import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, Box, Button, CircularProgress, MenuItem, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { format, parseISO } from 'date-fns';
import api from '../../api';
import apiErrorMessage from '../../apiError';
import AdminNavbar from '../../Component/AdminNavbar';
import SideLayout from '../../Component/SideLayout';

const ENTITIES = {
  user: ['User', 'users'],
  learner_license: ["Learner's license", "learner's licenses"],
  driving_license: ['Driving license', 'driving licenses'],
  driving_test: ['Driving test', 'driving tests'],
  vehicle: ['Vehicle', 'vehicles'],
  export: ['CSV export', 'CSV exports'],
};

const ACTIONS = {
  created: 'Created',
  updated: 'Updated',
  deleted: 'Deleted',
  password_changed: 'Password changed',
  password_reset: 'Password reset',
  exported: 'Exported',
};

const FIELDS = {
  user_id: 'User ID', owner_id: 'Owner ID', rto_officer_id: 'RTO officer ID', LLR_no: 'LLR number', llr_no: 'LLR number',
  LLR_issue_date: 'Issue date', LLR_expiry_date: 'Expiry date', RTO_name: 'RTO', contact_no: 'Contact number', driving_license_no: 'License number',
};
const fieldName = (key) => FIELDS[key] || (key.charAt(0).toUpperCase() + key.slice(1)).replaceAll('_', ' ');
const value = (v) => {
  if (v === null || v === '') return 'empty';
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v) ? format(parseISO(v), 'd MMM yyyy') : String(v);
};

/* An entry's details as plain sentences */
const describe = (details) => {
  if (!details) return [];
  const lines = Object.entries(details.changes || {}).map(([key, [from, to]]) =>
    from === null ? `${fieldName(key)}: ${value(to)}` : `${fieldName(key)}: ${value(from)} → ${value(to)}`
  );
  if (details.alsoDeleted) {
    const parts = Object.entries(details.alsoDeleted).map(([key, n]) => `${n} ${(n === 1 ? ENTITIES[key][0] : ENTITIES[key][1]).toLowerCase()}`);
    lines.push(`Also deleted: ${parts.join(', ')}`);
  }
  if (details.note) lines.push(details.note);
  return lines;
};

const Filter = ({ label, all, options, selected, onChange }) => (
  <TextField select size="small" label={label} value={selected} onChange={(e) => onChange(e.target.value)} sx={{ minWidth: 190 }}>
    <MenuItem value="all">{all}</MenuItem>
    {options.map(([key, text]) => (
      <MenuItem key={key} value={key}>{text}</MenuItem>
    ))}
  </TextField>
);

/* Who changed what, newest first. Read-only: the API has no way to edit or delete entries. */
const AuditLog = () => {
  const [entity, setEntity] = useState('all');
  const [action, setAction] = useState('all');
  const [entries, setEntries] = useState([]);
  const [nextBefore, setNextBefore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const latest = useRef(0); // ignore answers to a filter that has since changed

  const load = useCallback(async (before = null) => {
    const request = ++latest.current;
    setLoading(true);
    setError('');
    if (!before) setEntries([]);
    const params = {};
    if (entity !== 'all') params.entity = entity;
    if (action !== 'all') params.action = action;
    if (before) params.before = before;
    try {
      const { data } = await api.get('/admin/audit-log', { params });
      if (request !== latest.current) return;
      setEntries((shown) => (before ? [...shown, ...data.entries] : data.entries));
      setNextBefore(data.nextBefore);
    } catch (err) {
      if (request !== latest.current) return;
      setError(apiErrorMessage(err, 'Could not load the audit log.'));
    }
    setLoading(false);
  }, [entity, action]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <SideLayout navbar={<AdminNavbar />} tinted>
      <Typography variant="h4" component="h1" gutterBottom>Audit log</Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        Who changed which record, and when. Entries can't be edited or deleted here.
      </Typography>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 2 }}>
        <Filter label="Record" all="All records" options={Object.entries(ENTITIES).map(([k, [name]]) => [k, name])} selected={entity} onChange={setEntity} />
        <Filter label="Action" all="All actions" options={Object.entries(ACTIONS)} selected={action} onChange={setAction} />
      </Box>

      {entries.length > 0 && (
        <TableContainer component={Paper}>
          <Table size="small" aria-label="Audit log">
            <TableHead>
              <TableRow>
                <TableCell>When</TableCell>
                <TableCell>Who</TableCell>
                <TableCell>Action</TableCell>
                <TableCell>Record</TableCell>
                <TableCell>Details</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {entries.map((e) => (
                <TableRow key={e.id} sx={{ '& td': { verticalAlign: 'top' } }}>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{format(parseISO(e.at), 'd MMM yyyy, h:mm a')}</TableCell>
                  <TableCell>
                    {e.actor_name || 'Unknown'}
                    {e.actor_role && ` (${e.actor_role})`}
                    <Typography variant="caption" component="div" color="text.secondary">{e.actor_email}</Typography>
                  </TableCell>
                  <TableCell>{ACTIONS[e.action] || e.action}</TableCell>
                  <TableCell sx={{ overflowWrap: 'anywhere', minWidth: 160 }}>
                    <Typography variant="caption" component="div" color="text.secondary">{ENTITIES[e.entity]?.[0] || e.entity}</Typography>
                    {e.label}
                  </TableCell>
                  <TableCell sx={{ overflowWrap: 'anywhere', minWidth: 200 }}>
                    {describe(e.details).map((line) => <div key={line}>{line}</div>)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {!loading && !error && entries.length === 0 && (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          {entity === 'all' && action === 'all' ? 'Nothing recorded yet. Changes will appear here from now on.' : 'No entries match these filters.'}
        </Paper>
      )}

      {error && (
        <Alert
          severity="error"
          sx={{ mt: 2 }}
          action={<Button color="inherit" size="small" onClick={() => load(entries.length ? nextBefore : null)}>Retry</Button>}
        >
          {error}
        </Alert>
      )}

      {loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }} role="status" aria-label="Loading audit log">
          <CircularProgress />
        </Box>
      )}

      {nextBefore && !loading && !error && (
        <Box sx={{ textAlign: 'center', mt: 2 }}>
          <Button variant="outlined" onClick={() => load(nextBefore)}>Show older entries</Button>
        </Box>
      )}
    </SideLayout>
  );
};

export default AuditLog;
