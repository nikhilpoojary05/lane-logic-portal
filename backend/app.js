// Load .env before any route module reads process.env (e.g. JWT_SECRET)
require('dotenv').config();

const express = require('express');
const authRoutes = require('./routes/authRoutes');
const otpRoutes = require('./routes/otpRoutes');
const llrRoutes = require('./routes/llrRoutes');
const vehicleRoutes = require('./routes/vehicleRoutes');
const dlRoutes = require('./routes/dlRoutes');
const drivingtestRoutes = require('./routes/drivingtestRoutes');
const adminRoutes = require('./routes/adminRoutes');
const signRoutes = require('./routes/signRoutes');
const licenseRoutes = require('./routes/licenseRoutes');
const { startReminders } = require('./reminders');
const cors = require('cors');
const sendError = require('./utils/sendError');

const app = express();
app.use(cors());

app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/otp', otpRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', llrRoutes);
app.use('/api', vehicleRoutes);
app.use('/api', dlRoutes);
app.use('/api', drivingtestRoutes);
app.use('/api', signRoutes);
app.use('/api', licenseRoutes);

app.use('/api', (req, res) => {
  res.status(404).json({ success: false, error: 'Not found', message: 'Not found' });
});

// Last stop for anything a route didn't handle itself (e.g. malformed JSON bodies)
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, error: 'Invalid JSON', message: 'Invalid JSON' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, error: 'Request too large', message: 'Request too large' });
  }
  sendError(res, err);
});
// Only listen when run directly (`node app.js`); tests import the app instead
if (require.main === module) {
  // Not PORT: the React dev server reads PORT, and `npm run dev` starts both
  const PORT = process.env.API_PORT || 5000;
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    startReminders();
  });
}

module.exports = app;
