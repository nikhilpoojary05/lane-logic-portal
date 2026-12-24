import { Box, Typography } from '@mui/material';
import { formatDate } from '../timeline';

/* The facts on a digital license, as the holder and whoever checks it both see them */
const LicenseDetails = ({ license }) => {
  const rows = [
    ['Name', license.name || 'Not recorded'],
    ['License number', license.driving_license_no],
    ['State', license.state],
    ['Issued', formatDate(license.issue_date) || 'Not recorded'],
    ['Valid until', formatDate(license.expiry_date) || 'No end date'],
  ];
  return (
    <Box component="dl" sx={{ m: 0, display: 'grid', gap: 1.5 }}>
      {rows.map(([label, value]) => (
        <div key={label}>
          <Typography component="dt" variant="caption" color="text.secondary">{label}</Typography>
          <Typography component="dd" sx={{ m: 0, fontWeight: 600, overflowWrap: 'anywhere' }}>{value}</Typography>
        </div>
      ))}
    </Box>
  );
};

export default LicenseDetails;
